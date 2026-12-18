using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Npgsql;

namespace MiniSocial.Api.Articles;

internal sealed record PublishInput(Guid DraftId,string? DraftVersion,string? ArticleVersion,bool ConfirmVerified,bool ConfirmRestore);
internal sealed partial class ArticleDraftStore
{
    internal async Task<DraftResult> PublishAsync(int code,Guid actor,string key,PublishInput input,CancellationToken ct)
    {
        await using var connection=await OpenAsync(ct);
        await using var tx=await connection.BeginTransactionAsync(ct);
        const string scope="article:publish";
        var hash=SHA256.HashData(Encoding.UTF8.GetBytes(key));
        var fingerprint=SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new {code,input},WebJson));
        var replay=await ReadReceiptAsync(connection,tx,actor,scope,hash,fingerprint,ct);
        if(replay is not null) return replay;
        var article=await LockAsync(connection,tx,code,ct);
        if(article is null) return Missing();
        if(!Matches(article,input.DraftId,input.DraftVersion,input.ArticleVersion)) return Stale();
        if(!input.ConfirmVerified || article.State=="archived" && !input.ConfirmRestore) return new(422,Error:"publication_confirmation_required");
        var valid=await ScalarAsync(connection,tx,"""
            SELECT char_length(btrim(d.title)) BETWEEN 1 AND 200
               AND d.description_text ~ '[^[:space:]]' AND d.resolution_text ~ '[^[:space:]]'
               AND (SELECT count(*)<=20 AND coalesce(sum(byte_size),0)<=104857600 FROM mini_social.attachments WHERE id IN
                  (SELECT attachment_id FROM mini_social.revision_attachment_refs WHERE revision_id=d.id))
               AND NOT EXISTS(SELECT 1 FROM mini_social.revision_attachment_refs r
                   JOIN mini_social.attachments f ON f.id=r.attachment_id WHERE r.revision_id=d.id AND f.status<>'ready')
            FROM mini_social.article_revisions d WHERE d.id=@draft
            """,ct,("draft",input.DraftId));
        if(valid is not true) return new(422,Error:"publication_incomplete");
        var result=(string)(await ScalarAsync(connection,tx,"""
            WITH published AS (
                UPDATE mini_social.article_revisions d SET state='published',
                 revision_number=(SELECT coalesce(max(revision_number),0)+1 FROM mini_social.article_revisions WHERE article_id=@id),
                 published_at=statement_timestamp(),verified_at=statement_timestamp(),published_by_user_id=@actor
                WHERE d.id=@draft RETURNING d.id,d.published_at
            ), article AS (
                UPDATE mini_social.articles a SET state='published',has_ever_published=true,published_revision_id=p.id,
                  working_draft_id=NULL,last_published_at=p.published_at,archived_at=NULL,replacement_article_id=NULL,
                  row_version=row_version+1
                FROM published p WHERE a.id=@id RETURNING a.article_code,a.row_version,p.id,p.published_at
            )
            SELECT jsonb_build_object('code',article_code,'publishedRevisionId',id,'publishedAt',published_at,
              'articleVersion',encode(int8send(row_version),'base64'))::text FROM article
            """,ct,("id",article.Id),("draft",input.DraftId),("actor",actor)))!;
        await WriteReceiptAsync(connection,tx,actor,scope,hash,fingerprint,article.Id,result,ct);
        await tx.CommitAsync(ct);
        return new(200,result);
    }

    private static async Task<DraftResult?> ReadReceiptAsync(NpgsqlConnection connection,NpgsqlTransaction tx,Guid actor,string scope,
        byte[] hash,byte[] fingerprint,CancellationToken ct)
    {
        await ScalarAsync(connection,tx,"SELECT pg_advisory_xact_lock(hashtextextended(@gate,0))",ct,
            ("gate",$"{scope}:{actor:N}:{Convert.ToHexString(hash)}"));
        await using(var cmd=Command(connection,tx,"""
            SELECT request_fingerprint,result_payload::text,expires_at>statement_timestamp()
            FROM mini_social.operation_receipts WHERE actor_id=@actor AND scope=@scope AND idempotency_key_hash=@hash
            """,("actor",actor),("scope",scope),("hash",hash)))
        await using(var previous=await cmd.ExecuteReaderAsync(ct))
        {
            if(await previous.ReadAsync(ct))
            {
                if(!previous.GetBoolean(2)) return new(409,Error:"idempotency_expired");
                return previous.GetFieldValue<byte[]>(0).AsSpan().SequenceEqual(fingerprint) && !previous.IsDBNull(1)
                    ? new(200,previous.GetString(1)) : new(409,Error:"idempotency_conflict");
            }
        }
        return null;
    }

    private static async Task WriteReceiptAsync(NpgsqlConnection connection,NpgsqlTransaction tx,Guid actor,string scope,
        byte[] hash,byte[] fingerprint,Guid articleId,string result,CancellationToken ct)
    {
        await ExecuteAsync(connection,tx,"""
            INSERT INTO mini_social.operation_receipts(actor_id,scope,idempotency_key_hash,request_fingerprint,
              resource_id,result_payload,expires_at) VALUES (@actor,@scope,@hash,@fingerprint,@id,@result::jsonb,statement_timestamp()+interval '24 hours')
            """,ct,("actor",actor),("scope",scope),("hash",hash),("fingerprint",fingerprint),("id",articleId),("result",result));
    }

    internal async Task<DraftResult> SetPinAsync(int code,string version,Guid actor,string? key,CancellationToken ct)
    {
        await using var connection=await OpenAsync(ct);
        await using var tx=await connection.BeginTransactionAsync(ct);
        const string scope="article:pin";
        var hash=key is null ? null : SHA256.HashData(Encoding.UTF8.GetBytes(key));
        var fingerprint=SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new {code,version},WebJson));
        if(hash is not null)
        {
            var replay=await ReadReceiptAsync(connection,tx,actor,scope,hash,fingerprint,ct);
            if(replay is not null) return replay;
        }
        var article=await LockAsync(connection,tx,code,ct);
        if(article is null) return Missing();
        if(article.Version!=version) return Stale();
        if(key is not null && article.State!="published") return new(422,Error:"article_not_published");
        await ExecuteAsync(connection,tx,"""
            UPDATE mini_social.articles SET pinned_at=CASE WHEN @pin THEN statement_timestamp() END,row_version=row_version+1
            WHERE id=@id AND (pinned_at IS NOT NULL)<>@pin
            """,ct,("pin",key is not null),("id",article.Id));
        var result=(string)(await ScalarAsync(connection,tx,"""
            SELECT jsonb_build_object('code',article_code,'pinnedAt',pinned_at,'articleVersion',encode(int8send(row_version),'base64'))::text
            FROM mini_social.articles WHERE id=@id
            """,ct,("id",article.Id)))!;
        if(hash is not null) await WriteReceiptAsync(connection,tx,actor,scope,hash,fingerprint,article.Id,result,ct);
        await tx.CommitAsync(ct);
        return new(200,result);
    }

    internal async Task<DraftResult> ArchiveAsync(int code,string? version,int? replacement,CancellationToken ct)
    {
        await using var connection=await OpenAsync(ct);
        await using var tx=await connection.BeginTransactionAsync(ct);
        if(replacement==code || replacement is <1) return new(422,Error:"invalid_replacement");
        // Take both locks in article-code order so concurrent archive operations cannot deadlock.
        await ExecuteAsync(connection,tx,"SELECT id FROM mini_social.articles WHERE article_code=ANY(@codes) ORDER BY article_code FOR UPDATE",ct,
            ("codes",replacement is int other ? new[]{code,other} : new[]{code}));
        var article=await LockAsync(connection,tx,code,ct);
        if(article is null) return Missing();
        if(article.Version!=version) return Stale();
        var id=replacement is int target ? await ScalarAsync(connection,tx,
            "SELECT id FROM mini_social.articles WHERE article_code=@code AND state='published'",ct,("code",target)) : null;
        if(replacement.HasValue && id is not Guid) return new(422,Error:"invalid_replacement");
        await ExecuteAsync(connection,tx,"""
            UPDATE mini_social.articles SET state='archived',archived_at=statement_timestamp(),pinned_at=NULL,
                replacement_article_id=(SELECT id FROM mini_social.articles WHERE article_code=@replacement),row_version=row_version+1
            WHERE id=@id
            """,ct,("id",article.Id),("replacement",replacement??0));
        var result=await ReadAsync(connection,tx,code,ct);
        await tx.CommitAsync(ct);
        return new(200,result);
    }

    internal async Task<DraftResult> RestoreAsync(int code,Guid revision,Guid actor,string? version,CancellationToken ct)
    {
        await using var connection=await OpenAsync(ct);
        await using var tx=await connection.BeginTransactionAsync(ct);
        var article=await LockAsync(connection,tx,code,ct);
        if(article is null) return Missing();
        if(article.Draft.HasValue) return new(409,Error:"working_draft_exists");
        if(article.Version!=version) return Stale();
        if(await ScalarAsync(connection,tx,"SELECT 1 FROM mini_social.article_revisions WHERE id=@rev AND article_id=@id AND state='published'",
            ct,("rev",revision),("id",article.Id)) is null) return Missing();
        await InsertDraftAsync(connection,tx,article.Id,actor,"",revision,ct);
        await ExecuteAsync(connection,tx,"""
            UPDATE mini_social.article_revisions SET restored_from_revision_id=@rev
              WHERE id=(SELECT working_draft_id FROM mini_social.articles WHERE id=@id);
            UPDATE mini_social.articles SET row_version=row_version+1 WHERE id=@id;
            """,ct,("id",article.Id),("rev",revision));
        var result=await ReadAsync(connection,tx,code,ct);
        await tx.CommitAsync(ct);
        return new(200,result);
    }

    private const string RevisionFields = """
        'revisionId',r.id,'revisionNumber',r.revision_number,'publishedByDisplayName',u.display_name,
        'publishedAt',r.published_at,'verifiedAt',r.verified_at,'title',r.title,'code',a.article_code,
        'descriptionSnippet',left(r.description_text,240),'url','/articles/'||a.article_code,'pinnedAt',a.pinned_at,
        'product',CASE WHEN pr.id IS NOT NULL THEN jsonb_build_object('id',pr.id,'name',pr.name) END,
        'module',CASE WHEN mo.id IS NOT NULL THEN jsonb_build_object('id',mo.id,'name',mo.name) END,
        'tags',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY t.name)
            FROM mini_social.revision_tags links JOIN mini_social.tags t ON t.id=links.tag_id WHERE links.revision_id=r.id),'[]'::jsonb),
        'appliedVersions',r.applied_versions,
        'restoredFromRevisionNumber',(SELECT revision_number FROM mini_social.article_revisions WHERE id=r.restored_from_revision_id)
        """;
    private const string Documents = """
        'errorCodes',r.error_codes,'alternativePhrases',r.alternative_phrases,
        'descriptionDoc',r.description_doc,'resolutionDoc',r.resolution_doc,'richTextVersion',r.rich_text_version,'attachments',coalesce((SELECT jsonb_agg(jsonb_build_object(
           'id',f.id,'name',f.original_name,'mime',f.detected_mime,'byteSize',f.byte_size,'section',ref.section,'caption',ref.caption,
           'contentUrl','/api/v1/files/'||f.id||'/content','thumbnailUrl',CASE WHEN f.thumbnail_key IS NOT NULL THEN '/api/v1/files/'||f.id||'/thumbnail' END)
           ORDER BY ref.section,ref.position) FROM mini_social.revision_attachment_refs ref JOIN mini_social.attachments f ON f.id=ref.attachment_id
           WHERE ref.revision_id=r.id AND f.status='ready'),'[]'::jsonb)
        """;
    private const string RevisionJoins = """
        JOIN mini_social.users u ON u.id=r.published_by_user_id
        LEFT JOIN mini_social.products pr ON pr.id=r.product_id
        LEFT JOIN mini_social.modules mo ON mo.id=r.module_id
        """;

    internal async Task<DraftResult> HistoryAsync(int code,int? number,Guid? id,int page,int size,CancellationToken ct)
    {
        await using var connection=await OpenAsync(ct);
        if(id is Guid revision)
        {
            var detail=await ScalarAsync(connection,null,$"""
                SELECT jsonb_build_object({RevisionFields},{Documents})::text
                FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.article_id=a.id {RevisionJoins}
                WHERE a.article_code=@code AND r.id=@id AND r.state='published'
                """,ct,("code",code),("id",revision)) as string;
            return detail is null ? Missing() : new(200,detail);
        }
        var list=await ScalarAsync(connection,null,$"""
            WITH filtered AS (
                SELECT r.revision_number AS sort,jsonb_build_object({RevisionFields}) AS value
                FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.article_id=a.id {RevisionJoins}
                WHERE a.article_code=@code AND r.state='published' AND (@number=0 OR r.revision_number=@number)
            ), paged AS(SELECT * FROM filtered ORDER BY sort DESC LIMIT @size OFFSET @offset)
            SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(value ORDER BY sort DESC) FROM paged),'[]'::jsonb),
            'total',(SELECT count(*) FROM filtered),'page',@page,'pageSize',@size)::text
            WHERE EXISTS(SELECT 1 FROM mini_social.articles WHERE article_code=@code)
            """,ct,("code",code),("number",number??0),("size",size),("page",page),("offset",((long)page-1)*size)) as string;
        return list is null ? Missing() : new(200,list);
    }

    internal async Task<DraftResult> PublicAsync(int? code,int page,int size,bool pinned,Guid? product,Guid? module,Guid? tag,
        bool includeUnclassified,CancellationToken ct)
    {
        await using var connection=await OpenAsync(ct);
        if(code is int articleCode)
        {
            // Decide status and read the body in the same SQL snapshot.
            var json=await ScalarAsync(connection,null,$"""
                SELECT CASE WHEN a.state='published' THEN jsonb_build_object({RevisionFields},{Documents})
                ELSE jsonb_build_object('code',a.article_code,'state','archived','message','Bài viết đã ngừng áp dụng.',
                'replacement',(SELECT jsonb_build_object('code',n.article_code,'title',v.title,'url','/articles/'||n.article_code)
                   FROM mini_social.articles n JOIN mini_social.article_revisions v ON v.id=n.published_revision_id
                   WHERE n.id=a.replacement_article_id AND n.state='published')) END::text
                FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id {RevisionJoins}
                WHERE a.article_code=@code AND a.has_ever_published AND a.state IN ('published','archived')
                """,ct,("code",articleCode)) as string;
            if(json is null) return Missing();
            using var doc=JsonDocument.Parse(json);
            return new(doc.RootElement.TryGetProperty("state",out _) ? 410 : 200,json);
        }
        var list=(string)(await ScalarAsync(connection,null,$"""
            WITH filtered AS(
                SELECT a.last_published_at,a.pinned_at,a.article_code,jsonb_build_object({RevisionFields}) AS value
                FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id {RevisionJoins}
                WHERE a.state='published' AND (NOT @pinned OR a.pinned_at IS NOT NULL)
                  AND (@product='' OR r.product_id::text=@product OR (@unclassified AND r.product_id IS NULL))
                  AND (@module='' OR r.module_id::text=@module)
                  AND (@tag='' OR EXISTS(SELECT 1 FROM mini_social.revision_tags WHERE revision_id=r.id AND tag_id::text=@tag))
            ), paged AS(SELECT * FROM filtered ORDER BY CASE WHEN @pinned THEN pinned_at ELSE last_published_at END DESC,article_code DESC LIMIT @size OFFSET @offset)
            SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(value ORDER BY CASE WHEN @pinned THEN pinned_at ELSE last_published_at END DESC,article_code DESC)
               FROM paged),'[]'::jsonb),'total',(SELECT count(*) FROM filtered),'page',@page,'pageSize',@size)::text
            """,ct,("pinned",pinned),("size",size),("page",page),("offset",((long)page-1)*size),
            ("product",product?.ToString()??""),("module",module?.ToString()??""),("tag",tag?.ToString()??""),("unclassified",includeUnclassified)))!;
        return new(200,list);
    }
}
