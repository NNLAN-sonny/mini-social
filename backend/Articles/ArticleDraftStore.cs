using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Npgsql;

namespace MiniSocial.Api.Articles;

internal sealed record DraftResult(int Status, string? Json = null, string? Error = null);
internal sealed record DraftVersions(Guid DraftId, string? DraftVersion, string? ArticleVersion);
internal sealed record DraftMetadata(Guid? ProductId, Guid? ModuleId, Guid[]? TagIds, string? AppliedVersions,
    string[]? ErrorCodes, string[]? AlternativePhrases);
internal sealed record DraftAttachment(Guid AttachmentId, string? Section, int Position, string? Caption);
internal sealed record DraftSave(Guid DraftId, string? DraftVersion, string? ArticleVersion, string? Title,
    int RichTextVersion, JsonElement DescriptionDoc, JsonElement ResolutionDoc, DraftMetadata? Metadata,
    DraftAttachment[]? AttachmentRefs);

internal sealed partial class ArticleDraftStore(IConfiguration configuration)
{
    private const string EmptyDoc = """{"type":"doc","content":[{"type":"paragraph"}]}""";
    private const string Scope = "article:create";
    private static readonly JsonSerializerOptions WebJson = new(JsonSerializerDefaults.Web);

    private async Task<NpgsqlConnection> OpenAsync(CancellationToken ct)
    {
        var connection = new NpgsqlConnection(configuration.GetConnectionString("Postgres")
            ?? throw new NpgsqlException("PostgreSQL is not configured."));
        try { await connection.OpenAsync(ct); return connection; }
        catch { await connection.DisposeAsync(); throw; }
    }

    internal async Task<string> ListAsync(string query, string state, bool? hasDraft, bool pinnedOnly, bool unpinnedOnly, int page, int size, CancellationToken ct)
    {
        const string sql = """
            WITH filtered AS (
                SELECT a.article_code AS code, a.state, coalesce(d.title,p.title,'') AS title,
                       a.working_draft_id IS NOT NULL AS "hasDraft",
                       a.pinned_at AS "pinnedAt", encode(int8send(a.row_version),'base64') AS "articleVersion",
                       creator.display_name AS "createdByDisplayName",
                       publisher.display_name AS "publishedByDisplayName",
                       coalesce(d.updated_at,d.created_at) AS "draftUpdatedAt"
                FROM mini_social.articles a
                JOIN mini_social.users creator ON creator.id=a.created_by_user_id
                LEFT JOIN mini_social.article_revisions d ON d.id=a.working_draft_id
                LEFT JOIN mini_social.article_revisions p ON p.id=a.published_revision_id
                LEFT JOIN mini_social.users publisher ON publisher.id=p.published_by_user_id
                WHERE (@state='' OR a.state=@state)
                    AND (NOT @pinned OR a.pinned_at IS NOT NULL)
                    AND (NOT @unpinned OR a.pinned_at IS NULL)
                    AND (@has=-1 OR (a.working_draft_id IS NOT NULL)=(@has=1))
                    AND (@q='' OR strpos(a.article_code::text,trim(leading '#' from @q))>0
                         OR strpos(lower(coalesce(d.title,p.title,'')),lower(@q))>0)
            ), result_page AS (SELECT * FROM filtered ORDER BY code DESC LIMIT @size OFFSET @offset)
            SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.code DESC) FROM result_page r),'[]'::jsonb),
                'total',(SELECT count(*) FROM filtered),'page',@page,'pageSize',@size)::text
            """;
        await using var connection = await OpenAsync(ct);
        return (string)(await ScalarAsync(connection, null, sql, ct, ("state",state),("q",query),
            ("pinned",pinnedOnly),("unpinned",unpinnedOnly),("has",hasDraft.HasValue ? hasDraft.Value ? 1 : 0 : -1),("size",size),("page",page),("offset",((long)page-1)*size)))!;
    }

    internal async Task<DraftResult> FindAsync(int code, CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        return await ReadAsync(connection,null,code,ct) is { } json ? new(200,json) : Missing();
    }

    internal async Task<DraftResult> CreateAsync(Guid actor, string key, string title, CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(key));
        var fingerprint = SHA256.HashData(Encoding.UTF8.GetBytes(title));
        await ScalarAsync(connection,tx,"SELECT pg_advisory_xact_lock(hashtextextended(@gate,0))",ct,
            ("gate",$"{Scope}:{actor:N}:{Convert.ToHexString(hash)}"));
        const string previous = """
            SELECT request_fingerprint, result_payload::text, expires_at > statement_timestamp()
            FROM mini_social.operation_receipts WHERE actor_id=@actor AND scope=@scope AND idempotency_key_hash=@hash
            """;
        var hadExpired = false;
        await using (var command = Command(connection,tx,previous,("actor",actor),("scope",Scope),("hash",hash)))
        await using (var reader = await command.ExecuteReaderAsync(ct))
        {
            if (await reader.ReadAsync(ct))
            {
                if (reader.GetBoolean(2))
                {
                    return reader.GetFieldValue<byte[]>(0).AsSpan().SequenceEqual(fingerprint) && !reader.IsDBNull(1)
                        ? new(201,reader.GetString(1)) : new(409,Error:"idempotency_conflict");
                }
                hadExpired = true;
            }
        }
        if (hadExpired)
        {
            return new(409,Error:"idempotency_expired");
        }

        var article = Guid.NewGuid();
        var code = (int)(await ScalarAsync(connection,tx,"""
            INSERT INTO mini_social.articles(id,state,created_by_user_id) VALUES (@id,'draft',@actor)
            RETURNING article_code
            """,ct,("id",article),("actor",actor)))!;
        await InsertDraftAsync(connection,tx,article,actor,title,null,ct);
        var result = await ReadAsync(connection,tx,code,ct);
        await ExecuteAsync(connection,tx,"""
            INSERT INTO mini_social.operation_receipts(actor_id,scope,idempotency_key_hash,request_fingerprint,
                resource_id,result_version,result_payload,expires_at)
            VALUES (@actor,@scope,@hash,@fingerprint,@id,1,@payload::jsonb,statement_timestamp()+interval '24 hours')
            """,ct,("actor",actor),("scope",Scope),("hash",hash),("fingerprint",fingerprint),("id",article),("payload",result!));
        await tx.CommitAsync(ct);
        return new(201,result);
    }

    internal async Task<DraftResult> FromCurrentAsync(int code, Guid actor, string? version, CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        var article = await LockAsync(connection,tx,code,ct);
        if (article is null) return Missing();
        if (article.Draft.HasValue) return new(200,await ReadAsync(connection,tx,code,ct));
        if (article.Version != version) return Stale();
        if (article.State == "archived") return new(409,Error:"archived_article");
        await InsertDraftAsync(connection,tx,article.Id,actor,"",article.Published,ct);
        await ExecuteAsync(connection,tx,"UPDATE mini_social.articles SET row_version=row_version+1 WHERE id=@id",ct,("id",article.Id));
        var result = await ReadAsync(connection,tx,code,ct);
        await tx.CommitAsync(ct);
        return new(200,result);
    }

    internal async Task<DraftResult> SaveAsync(int code, Guid actor, DraftSave input, string description, string resolution, CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        var article = await LockAsync(connection,tx,code,ct);
        if (article is null) return Missing();
        if (!Matches(article,input.DraftId,input.DraftVersion,input.ArticleVersion)) return Stale();

        var meta = JsonSerializer.Serialize(input.Metadata,WebJson);
        var allowed = await ScalarAsync(connection,tx,"""
            WITH requested AS (SELECT @meta::jsonb AS m),
            product AS (SELECT p.* FROM mini_social.products p, requested WHERE p.id=(m->>'productId')::uuid FOR SHARE OF p),
            module AS (SELECT mo.* FROM mini_social.modules mo, requested WHERE mo.id=(m->>'moduleId')::uuid FOR SHARE OF mo),
            tags AS (SELECT t.* FROM mini_social.tags t, requested WHERE t.id IN
                (SELECT jsonb_array_elements_text(m->'tagIds')::uuid) FOR SHARE OF t)
            SELECT (m->>'productId' IS NULL OR EXISTS(SELECT 1 FROM product WHERE is_active OR id=d.product_id))
              AND (m->>'moduleId' IS NULL OR EXISTS(SELECT 1 FROM module,product
                  WHERE module.product_id=product.id AND ((module.is_active AND product.is_active) OR module.id=d.module_id)))
              AND (SELECT count(*) FROM tags WHERE is_active OR EXISTS(SELECT 1 FROM mini_social.revision_tags rt
                  WHERE rt.revision_id=d.id AND rt.tag_id=tags.id))=jsonb_array_length(m->'tagIds')
            FROM mini_social.article_revisions d, requested WHERE d.id=@draft
            """,ct,("meta",meta),("draft",input.DraftId));
        if (allowed is not true) return new(422,Error:"invalid_metadata");
        var attachments = JsonSerializer.Serialize(input.AttachmentRefs,WebJson);
        var lockedRefs = await ScalarAsync(connection,tx,"""
            SELECT count(*) FROM (SELECT f.id FROM mini_social.attachments f
                WHERE f.article_id=@article AND f.id IN (SELECT (v->>'attachmentId')::uuid FROM jsonb_array_elements(@refs::jsonb) v)
                  AND f.status='ready' ORDER BY f.id FOR UPDATE) locked
            """,ct,("refs",attachments),("article",article.Id));
        if (Convert.ToInt64(lockedRefs) != input.AttachmentRefs!.Select(r=>r.AttachmentId).Distinct().Count())
            return new(409,Error:"file_expired");
        var invalidRefs = (bool)(await ScalarAsync(connection,tx,"""
            WITH requested AS (
                SELECT (v->>'attachmentId')::uuid AS id FROM jsonb_array_elements(@refs::jsonb) v
            ), unique_ids AS (SELECT DISTINCT id FROM requested)
            SELECT count(*) > 20 OR coalesce(sum(f.byte_size),0) > 104857600
                OR count(*)<>count(f.id) FROM unique_ids x
                LEFT JOIN mini_social.attachments f ON f.id=x.id AND f.article_id=@article AND f.status='ready'
            """,ct,("refs",attachments),("article",article.Id)))!;
        if (invalidRefs) return new(422,Error:"invalid_attachments");

        await ExecuteAsync(connection,tx,"""
            WITH m AS (SELECT @meta::jsonb AS value)
            UPDATE mini_social.article_revisions SET
                title=@title, description_doc=@description::jsonb, resolution_doc=@resolution::jsonb,
                description_text=@descriptionText, resolution_text=@resolutionText, rich_text_version=1,
                product_id=(m.value->>'productId')::uuid, module_id=(m.value->>'moduleId')::uuid,
                applied_versions=m.value->>'appliedVersions',
                error_codes=ARRAY(SELECT jsonb_array_elements_text(m.value->'errorCodes')),
                alternative_phrases=ARRAY(SELECT jsonb_array_elements_text(m.value->'alternativePhrases')),
                updated_at=statement_timestamp(),updated_by_user_id=@actor,row_version=row_version+1
            FROM m WHERE id=@draft;
            DELETE FROM mini_social.revision_tags WHERE revision_id=@draft;
            INSERT INTO mini_social.revision_tags(revision_id,tag_id)
                SELECT @draft,jsonb_array_elements_text(@meta::jsonb->'tagIds')::uuid;
            DELETE FROM mini_social.revision_attachment_refs WHERE revision_id=@draft;
            INSERT INTO mini_social.revision_attachment_refs(article_id,revision_id,attachment_id,section,position,caption)
                SELECT @article,@draft,(v->>'attachmentId')::uuid,v->>'section',(v->>'position')::int,v->>'caption'
                FROM jsonb_array_elements(@refs::jsonb) v;
            UPDATE mini_social.articles SET row_version=row_version+1 WHERE id=@article;
            """,ct,("meta",meta),("title",input.Title!),("description",input.DescriptionDoc.GetRawText()),
            ("resolution",input.ResolutionDoc.GetRawText()),("descriptionText",description),("resolutionText",resolution),
            ("actor",actor),("draft",input.DraftId),("article",article.Id),("refs",attachments));
        var result = await ReadAsync(connection,tx,code,ct);
        await tx.CommitAsync(ct);
        return new(200,result);
    }

    internal async Task<DraftResult> DiscardAsync(int code, DraftVersions input, CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        await using var tx = await connection.BeginTransactionAsync(ct);
        var article = await LockAsync(connection,tx,code,ct);
        if (article is null) return Missing();
        if (!Matches(article,input.DraftId,input.DraftVersion,input.ArticleVersion)) return Stale();
        await ExecuteAsync(connection,tx,"""
            UPDATE mini_social.articles SET working_draft_id=NULL,row_version=row_version+1 WHERE id=@article;
            DELETE FROM mini_social.revision_attachment_refs WHERE revision_id=@draft;
            DELETE FROM mini_social.revision_tags WHERE revision_id=@draft;
            DELETE FROM mini_social.article_revisions WHERE id=@draft;
            """,ct,("article",article.Id),("draft",input.DraftId));
        await tx.CommitAsync(ct);
        return new(204);
    }

    private static async Task InsertDraftAsync(NpgsqlConnection connection, NpgsqlTransaction tx, Guid article,
        Guid actor, string title, Guid? published, CancellationToken ct)
    {
        var draft = Guid.NewGuid();
        if (published is { } revision)
        {
            await ExecuteAsync(connection,tx,"""
                INSERT INTO mini_social.article_revisions(id,article_id,state,title,description_doc,resolution_doc,
                    rich_text_version,description_text,resolution_text,product_id,module_id,applied_versions,error_codes,
                    alternative_phrases,updated_at,updated_by_user_id)
                SELECT @draft,@article,'working',title,description_doc,resolution_doc,rich_text_version,description_text,
                    resolution_text,product_id,module_id,applied_versions,error_codes,alternative_phrases,statement_timestamp(),@actor
                FROM mini_social.article_revisions WHERE id=@published;
                INSERT INTO mini_social.revision_tags(revision_id,tag_id)
                    SELECT @draft,tag_id FROM mini_social.revision_tags WHERE revision_id=@published;
                INSERT INTO mini_social.revision_attachment_refs(article_id,revision_id,attachment_id,section,position,caption)
                    SELECT article_id,@draft,attachment_id,section,position,caption
                    FROM mini_social.revision_attachment_refs WHERE revision_id=@published;
                """,ct,("draft",draft),("article",article),("actor",actor),("published",revision));
        }
        else
        {
            await ExecuteAsync(connection,tx,"""
                INSERT INTO mini_social.article_revisions(id,article_id,state,title,description_doc,resolution_doc,updated_at,updated_by_user_id)
                VALUES (@draft,@article,'working',@title,@doc::jsonb,@doc::jsonb,statement_timestamp(),@actor)
                """,ct,("draft",draft),("article",article),("title",title),("doc",EmptyDoc),("actor",actor));
        }
        await ExecuteAsync(connection,tx,"UPDATE mini_social.articles SET working_draft_id=@draft WHERE id=@article",ct,
            ("draft",draft),("article",article));
    }

    private static async Task<string?> ReadAsync(NpgsqlConnection connection,NpgsqlTransaction? tx,int code,CancellationToken ct)
    {
        const string sql = """
            SELECT jsonb_build_object('code',a.article_code,'state',a.state,'hasEverPublished',a.has_ever_published,
                'articleVersion',encode(int8send(a.row_version),'base64'),'currentPublishedRevisionId',a.published_revision_id,
                'createdByDisplayName',creator.display_name,'publishedByDisplayName',publisher.display_name,
                'currentPublicSummary',CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('title',p.title) END,
                'draft',CASE WHEN d.id IS NOT NULL THEN jsonb_build_object(
                    'id',d.id,'draftVersion',encode(int8send(d.row_version),'base64'),'title',d.title,'descriptionDoc',d.description_doc,
                    'resolutionDoc',d.resolution_doc,'richTextVersion',d.rich_text_version,'updatedAt',coalesce(d.updated_at,d.created_at),
                    'updatedByDisplayName',editor.display_name,
                    'metadata',jsonb_build_object('productId',d.product_id,'moduleId',d.module_id,'appliedVersions',d.applied_versions,
                        'tagIds',coalesce((SELECT jsonb_agg(t.tag_id ORDER BY t.tag_id) FROM mini_social.revision_tags t WHERE t.revision_id=d.id),'[]'::jsonb),
                        'errorCodes',d.error_codes,'alternativePhrases',d.alternative_phrases),
                    'attachmentRefs',coalesce((SELECT jsonb_agg(jsonb_build_object('attachmentId',r.attachment_id,
                        'section',r.section,'position',r.position,'caption',r.caption,'name',f.original_name,'mime',f.detected_mime) ORDER BY r.section,r.position,r.attachment_id)
                        FROM mini_social.revision_attachment_refs r JOIN mini_social.attachments f ON f.id=r.attachment_id WHERE r.revision_id=d.id),'[]'::jsonb)) END)::text
            FROM mini_social.articles a
            JOIN mini_social.users creator ON creator.id=a.created_by_user_id
            LEFT JOIN mini_social.article_revisions d ON d.id=a.working_draft_id
            LEFT JOIN mini_social.article_revisions p ON p.id=a.published_revision_id
            LEFT JOIN mini_social.users publisher ON publisher.id=p.published_by_user_id
            LEFT JOIN mini_social.users editor ON editor.id=d.updated_by_user_id
            WHERE a.article_code=@code
            """;
        return await ScalarAsync(connection,tx,sql,ct,("code",code)) as string;
    }

    private static async Task<ArticleLock?> LockAsync(NpgsqlConnection connection,NpgsqlTransaction tx,int code,CancellationToken ct)
    {
        const string sql = """
            SELECT a.id,a.working_draft_id,a.published_revision_id,encode(int8send(a.row_version),'base64'),
                encode(int8send(d.row_version),'base64'),a.state
            FROM mini_social.articles a LEFT JOIN mini_social.article_revisions d ON d.id=a.working_draft_id
            WHERE a.article_code=@code FOR UPDATE OF a
            """;
        // Lock the article before reading its current draft version to avoid inspecting an older join snapshot.
        if (await ScalarAsync(connection,tx,"SELECT 1 FROM mini_social.articles WHERE article_code=@code FOR UPDATE",ct,("code",code)) is null)
            return null;
        await using var command = Command(connection,tx,sql,("code",code));
        await using var row = await command.ExecuteReaderAsync(ct);
        if (!await row.ReadAsync(ct)) return null;
        return new(row.GetGuid(0),row.IsDBNull(1)?null:row.GetGuid(1),row.IsDBNull(2)?null:row.GetGuid(2),
            row.GetString(3),row.IsDBNull(4)?null:row.GetString(4),row.GetString(5));
    }

    private static bool Matches(ArticleLock article, Guid draft, string? draftVersion,string? articleVersion) =>
        article.Draft == draft && article.DraftVersion == draftVersion && article.Version == articleVersion;

    private static DraftResult Missing() => new(404,Error:"article_not_found");
    private static DraftResult Stale() => new(409,Error:"concurrency_conflict");
    private sealed record ArticleLock(Guid Id,Guid? Draft,Guid? Published,string Version,string? DraftVersion,string State);

    private static NpgsqlCommand Command(NpgsqlConnection connection,NpgsqlTransaction? tx,string sql,params (string Name,object Value)[] args)
    {
        var command = new NpgsqlCommand(sql,connection,tx);
        foreach (var (name,value) in args) command.Parameters.AddWithValue(name,value);
        return command;
    }
    private static async Task<object?> ScalarAsync(NpgsqlConnection connection,NpgsqlTransaction? tx,string sql,
        CancellationToken ct,params (string Name,object Value)[] args)
    {
        await using var command = Command(connection,tx,sql,args);
        return await command.ExecuteScalarAsync(ct);
    }
    private static async Task ExecuteAsync(NpgsqlConnection connection,NpgsqlTransaction tx,string sql,
        CancellationToken ct,params (string Name,object Value)[] args)
    {
        await using var command = Command(connection,tx,sql,args);
        await command.ExecuteNonQueryAsync(ct);
    }
}
