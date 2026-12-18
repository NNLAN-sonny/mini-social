using System.Security.Cryptography;
using Microsoft.AspNetCore.Mvc;
using MiniSocial.Api.Identity;
using Npgsql;

namespace MiniSocial.Api.Articles;

internal sealed class AttachmentStorage(IWebHostEnvironment host, IConfiguration config)
{
    internal string Root => Path.Combine(host.ContentRootPath, ".local-storage");
    internal string PathFor(string key)
    {
        var path = Path.GetFullPath(Path.Combine(Root, key));
        if (!path.StartsWith(Root + Path.DirectorySeparatorChar, StringComparison.Ordinal))
            throw new InvalidDataException("Invalid storage key.");
        return path;
    }
    internal async Task<NpgsqlConnection> Open(CancellationToken ct)
    {
        var db = new NpgsqlConnection(config.GetConnectionString("Postgres"));
        try { await db.OpenAsync(ct); return db; }
        catch { await db.DisposeAsync(); throw; }
    }
    internal static NpgsqlCommand Command(NpgsqlConnection db, string sql, params (string,object)[] args)
    {
        var cmd = new NpgsqlCommand(sql, db);
        foreach (var (name,value) in args) cmd.Parameters.AddWithValue(name,value);
        return cmd;
    }
}

internal static class AttachmentEndpoints
{
    internal static void MapAttachments(this WebApplication app)
    {
        var group = app.MapGroup("/api/v1/admin/articles/{code:int}/attachments")
            .RequireAuthorization(AuthEndpoints.ReadyAdmin).AddEndpointFilter(AuthEndpoints.CheckCsrfAsync);
        group.MapPost("", Upload);
        group.MapGet("/{id:guid}", Status);
        group.MapDelete("/{id:guid}", Delete);
        app.MapGet("/api/v1/files/{id:guid}/{kind}", Download).RequireAuthorization();
    }

    private static async Task<IResult> Upload(int code, HttpContext ctx, AttachmentStorage store, CancellationToken ct)
    {
        if (!ctx.Request.HasFormContentType) return Results.StatusCode(415);
        const long maxBody=21*1024*1024;
        if(ctx.Request.ContentLength>maxBody) return Results.StatusCode(413);
        var limit=ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
        if (limit is {IsReadOnly:false}) limit.MaxRequestBodySize=maxBody;
        var form = await ctx.Request.ReadFormAsync(ct);
        if (form.Files.Count != 1 || form.Files["file"] is not {} file || file.Length < 1) return Results.UnprocessableEntity();
        if (file.Length > 20 * 1024 * 1024) return Results.StatusCode(413);
        var name = Path.GetFileName(file.FileName.Replace('\\','/'));
        if (name.Length is 0 or > 255 || name.Any(char.IsControl)) return Results.UnprocessableEntity();
        if (!LocalAttachmentWorker.Types.TryGetValue(Path.GetExtension(name), out var mime)
            || (!string.IsNullOrEmpty(file.ContentType) && file.ContentType!="application/octet-stream"
                && !string.Equals(file.ContentType,mime,StringComparison.OrdinalIgnoreCase))) return Results.StatusCode(415);
        await using var db = await store.Open(ct);
        var id = Guid.NewGuid();
        var key = id.ToString("N");
        Directory.CreateDirectory(store.Root);
        // Commit pending metadata after the complete blob is closed. The worker also removes orphan blobs.
        var path = store.PathFor(key);
        byte[] hash;
        try
        {
            await using var output = new FileStream(path,FileMode.CreateNew,FileAccess.ReadWrite,FileShare.None);
            await file.CopyToAsync(output,ct);
            output.Position = 0;
            hash = await SHA256.HashDataAsync(output,ct);
        }
        catch (IOException) { File.Delete(path); return Results.StatusCode(503); }
        catch { File.Delete(path); throw; }
        using var cmd = AttachmentStorage.Command(db,"""
            INSERT INTO mini_social.attachments(id,article_id,storage_key,original_name,detected_mime,byte_size,sha256,status,created_by_user_id)
            SELECT @id,id,@key,@name,@mime,@size,@hash,'pending',@actor FROM mini_social.articles WHERE article_code=@code
            """,("id",id),("key",key),("name",name),("mime",mime),("size",file.Length),("hash",hash),
            ("actor",SessionAuthentication.Current(ctx)!.User.Id),("code",code));
        if (await cmd.ExecuteNonQueryAsync(ct) == 0) { File.Delete(path); return Results.NotFound(); }
        return Results.Json(new {id,status="pending",originalName=name,byteSize=file.Length},statusCode:202);
    }

    private static async Task<IResult> Status(int code,Guid id,AttachmentStorage store,CancellationToken ct)
    {
        await using var db = await store.Open(ct);
        using var cmd = AttachmentStorage.Command(db,"""
            SELECT original_name,detected_mime,byte_size,f.status,scan_result_code,f.row_version,thumbnail_key
            FROM mini_social.attachments f JOIN mini_social.articles a ON a.id=f.article_id
            WHERE f.id=@id AND a.article_code=@code AND f.status NOT IN ('deleted','deleting')
            """,("id",id),("code",code));
        await using var row = await cmd.ExecuteReaderAsync(ct);
        if (!await row.ReadAsync(ct)) return Results.NotFound();
        var status = row.GetString(3);
        var url = "/api/v1/files/"+id;
        return Results.Ok(new {id,originalName=row.GetString(0),mime=row.GetString(1),byteSize=row.GetInt64(2),status,
            safeReasonCode=row.IsDBNull(4)?null:row.GetString(4),rowVersion=row.GetInt64(5).ToString(),
            contentUrl=status=="ready"?url+"/content":null,thumbnailUrl=status=="ready"&&!row.IsDBNull(6)?url+"/thumbnail":null});
    }

    internal sealed record Version(string RowVersion);
    private static async Task<IResult> Delete(int code, Guid id,[FromBody] Version input,AttachmentStorage store,CancellationToken ct)
    {
        if(!long.TryParse(input.RowVersion,out var version)) return Results.BadRequest();
        await using var db = await store.Open(ct);
        await using var tx=await db.BeginTransactionAsync(ct);
        using var locked=AttachmentStorage.Command(db,"SELECT f.id FROM mini_social.attachments f JOIN mini_social.articles a ON a.id=f.article_id WHERE f.id=@id AND a.article_code=@code FOR UPDATE OF f",("id",id),("code",code));
        if(await locked.ExecuteScalarAsync(ct) is null) return Results.NotFound();
        using var claim = AttachmentStorage.Command(db,"""
            UPDATE mini_social.attachments f SET status='deleting',row_version=f.row_version+1
            FROM mini_social.articles a WHERE a.article_code=@code AND a.id=f.article_id AND f.id=@id
              AND f.row_version=@version AND f.status NOT IN ('deleted','deleting')
              AND NOT EXISTS(SELECT FROM mini_social.revision_attachment_refs r WHERE r.attachment_id=f.id)
            """,("code",code),("id",id),("version",version));
        if(await claim.ExecuteNonQueryAsync(ct)!=1) return Results.Conflict();
        await tx.CommitAsync(ct);
        return Results.NoContent();
    }

    private static async Task<IResult> Download(Guid id,string kind,HttpContext ctx,AttachmentStorage store,CancellationToken ct)
    {
        if (kind is not ("thumbnail" or "content")) return Results.NotFound();
        await using var db = await store.Open(ct);
        using var cmd = AttachmentStorage.Command(db,"""
            SELECT CASE WHEN @thumb THEN thumbnail_key ELSE storage_key END,original_name,detected_mime
            FROM mini_social.attachments f JOIN mini_social.articles a ON a.id=f.article_id
            WHERE f.id=@id AND f.status='ready' AND (@admin OR (a.state='published' AND EXISTS
              (SELECT FROM mini_social.revision_attachment_refs r WHERE r.attachment_id=f.id AND r.revision_id=a.published_revision_id)))
            """,("id",id),("thumb",kind=="thumbnail"),("admin",ctx.User.IsInRole("Admin")));
        await using var row = await cmd.ExecuteReaderAsync(ct);
        if (!await row.ReadAsync(ct) || row.IsDBNull(0)) return Results.NotFound();
        var path = store.PathFor(row.GetString(0));
        if (!File.Exists(path)) return Results.NotFound();
        var mime = kind=="thumbnail"?"image/png":row.GetString(2);
        ctx.Response.Headers.XContentTypeOptions="nosniff";
        return Results.File(path,mime,mime.StartsWith("image/")?null:row.GetString(1));
    }
}
