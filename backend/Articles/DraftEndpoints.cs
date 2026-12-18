using System.Buffers.Binary;
using Microsoft.AspNetCore.Mvc;
using MiniSocial.Api.Identity;
using Npgsql;

namespace MiniSocial.Api.Articles;

internal static class DraftEndpoints
{
    internal static void MapArticleDrafts(this WebApplication app)
    {
        var group = app.MapGroup("/api/v1/admin/articles")
            .RequireAuthorization(AuthEndpoints.ReadyAdmin)
            .AddEndpointFilter(AuthEndpoints.CheckCsrfAsync);
        group.MapGet("", ListAsync);
        group.MapGet("/{code:int:min(1)}", async (int code, ArticleDraftStore store, CancellationToken ct) =>
            Result(await store.FindAsync(code,ct)));
        group.MapPost("", CreateAsync);
        group.MapPost("/{code:int:min(1)}/draft/from-current", FromCurrentAsync);
        group.MapPut("/{code:int:min(1)}/draft", SaveAsync);
        group.MapPost("/{code:int:min(1)}/publish", async (int code, PublishInput input, HttpContext context,ArticleDraftStore store,CancellationToken ct) =>
        {
            var header=context.Request.Headers["Idempotency-Key"];
            if(header.Count!=1 || header[0] is not {Length:>=1 and <=128} key || key.Any(ch=>ch<=' ' || ch>=127 || ch==','))
                return Invalid("invalid_idempotency_key","Cần mã yêu cầu hợp lệ.");
            if(!ValidVersions(input.DraftId,input.DraftVersion,input.ArticleVersion))
                return Invalid("invalid_draft_version","Phiên bản bản nháp không hợp lệ.");
            return Result(await store.PublishAsync(code,SessionAuthentication.Current(context)!.User.Id,key,input,ct));
        });
        group.MapPost("/{code:int:min(1)}/pin", async (int code,ArticleVersion input,HttpContext context,ArticleDraftStore store,CancellationToken ct) =>
        {
            var header=context.Request.Headers["Idempotency-Key"];
            if(header.Count!=1 || header[0] is not {Length:>=1 and <=128} key || key.Any(ch=>ch<=' ' || ch>=127 || ch==','))
                return Invalid("invalid_idempotency_key","Cần mã yêu cầu hợp lệ.");
            return await SetPinAsync(code,input,key,context,store,ct);
        });
        group.MapPost("/{code:int:min(1)}/unpin", async (int code,ArticleVersion input,HttpContext context,ArticleDraftStore store,CancellationToken ct) =>
            await SetPinAsync(code,input,null,context,store,ct));
        group.MapPost("/{code:int:min(1)}/archive",async (int code,ArchiveInput input,ArticleDraftStore store,CancellationToken ct)=>
            ValidVersion(input.ArticleVersion) ? Result(await store.ArchiveAsync(code,input.ArticleVersion,input.ReplacementCode,ct))
                : Invalid("invalid_article_version","Phiên bản bài không hợp lệ."));
        group.MapGet("/{code:int:min(1)}/revisions",async (int code,int? revisionNumber,int? page,int? pageSize,ArticleDraftStore store,CancellationToken ct)=>
            revisionNumber is <1 || page is <1 || pageSize is <1 or >50 ? Invalid("invalid_page","Tham số lịch sử không hợp lệ.")
                : Result(await store.HistoryAsync(code,revisionNumber,null,page??1,pageSize??20,ct)));
        group.MapGet("/{code:int:min(1)}/revisions/{revision:guid}",async (int code,Guid revision,ArticleDraftStore store,CancellationToken ct)=>
            Result(await store.HistoryAsync(code,null,revision,1,1,ct)));
        group.MapPost("/{code:int:min(1)}/draft/from-revision/{revision:guid}",async (int code,Guid revision,ArticleVersion input,
            HttpContext context,ArticleDraftStore store,CancellationToken ct)=>
            ValidVersion(input.Version) ? Result(await store.RestoreAsync(code,revision,SessionAuthentication.Current(context)!.User.Id,input.Version,ct))
                : Invalid("invalid_article_version","Phiên bản bài không hợp lệ."));
        var pub=app.MapGroup("/api/v1/articles").RequireAuthorization();
        pub.MapGet("",async (int? page,int? pageSize,bool? pinnedOnly,Guid? productId,Guid? moduleId,Guid? tagId,bool? includeUnclassified,
            ArticleDraftStore store,CancellationToken ct)=> page is <1 || pageSize is <1 or >50 ? Invalid("invalid_page","Trang không hợp lệ.")
                : Result(await store.PublicAsync(null,page??1,pageSize??20,pinnedOnly??false,productId,moduleId,tagId,includeUnclassified??false,ct)));
        pub.MapGet("/{code:int:min(1)}",PublicDetailAsync);
        pub.MapGet("/by-code/{code:int:min(1)}",PublicDetailAsync);
        group.MapDelete("/{code:int:min(1)}/draft", async (int code, [FromBody] DraftVersions input, ArticleDraftStore store, CancellationToken ct) =>
            ValidVersions(input.DraftId,input.DraftVersion,input.ArticleVersion)
                ? Result(await store.DiscardAsync(code,input,ct))
                : Invalid("invalid_draft_version","Phiên bản bản nháp không hợp lệ."));
    }

    private static async Task<IResult> PublicDetailAsync(int code,ArticleDraftStore store,CancellationToken ct) =>
        Result(await store.PublicAsync(code,1,1,false,null,null,null,false,ct));

    private static async Task<IResult> SetPinAsync(int code,ArticleVersion input,string? key,HttpContext context,ArticleDraftStore store,CancellationToken ct) =>
        ValidVersion(input.Version) ? Result(await store.SetPinAsync(code,input.Version!,SessionAuthentication.Current(context)!.User.Id,key,ct))
            : Invalid("invalid_article_version","Phiên bản bài không hợp lệ.");

    private sealed record ArchiveInput(string? ArticleVersion,int? ReplacementCode);
    private static async Task<IResult> ListAsync(string? q,string? state,bool? hasDraft,bool? pinnedOnly,bool? unpinnedOnly,int? page,int? pageSize,
        ArticleDraftStore store,CancellationToken ct)
    {
        if (state is not (null or "draft" or "published" or "archived") || q?.Length > 254
            || page is < 1 || pageSize is < 1 or > 50)
            return Invalid("invalid_article_filters","Bộ lọc bài viết không hợp lệ.");
        return Results.Text(await store.ListAsync(q?.Trim()??"",state??"",hasDraft,pinnedOnly??false,unpinnedOnly??false,page??1,pageSize??20,ct),
            "application/json");
    }

    private static async Task<IResult> CreateAsync(CreateInput input,HttpContext context,ArticleDraftStore store,CancellationToken ct)
    {
        var key = context.Request.Headers["Idempotency-Key"];
        var title = input.Title?.Trim() ?? "";
        if (key.Count != 1 || key[0] is not { Length: >= 1 and <= 128 } value
            || value.Any(ch => ch <= ' ' || ch >= 127 || ch == ','))
            return Invalid("invalid_idempotency_key","Cần mã yêu cầu hợp lệ để tạo bài.");
        if (!ValidTitle(title)) return Invalid("invalid_title","Tiêu đề tối đa 200 ký tự.");
        return Result(await store.CreateAsync(SessionAuthentication.Current(context)!.User.Id,value,title,ct));
    }

    private static async Task<IResult> FromCurrentAsync(int code,ArticleVersion input,HttpContext context,
        ArticleDraftStore store,CancellationToken ct)
    {
        if (!ValidVersion(input.Version)) return Invalid("invalid_article_version","Phiên bản bài không hợp lệ.");
        return Result(await store.FromCurrentAsync(code,SessionAuthentication.Current(context)!.User.Id,input.Version,ct));
    }

    private static async Task<IResult> SaveAsync(int code,DraftSave input,HttpContext context,
        ArticleDraftStore store,CancellationToken ct)
    {
        if (!ValidVersions(input.DraftId,input.DraftVersion,input.ArticleVersion))
            return Invalid("invalid_draft_version","Phiên bản bản nháp không hợp lệ.");
        var title = input.Title?.Trim() ?? "";
        if (!ValidTitle(title)) return Invalid("invalid_title","Tiêu đề tối đa 200 ký tự.");
        if (input.RichTextVersion != 1 || !DraftContent.TryExtract(input.DescriptionDoc,out var description)
            || !DraftContent.TryExtract(input.ResolutionDoc,out var resolution))
            return Invalid("invalid_rich_text","Mô tả lỗi hoặc phương án xử lý có cấu trúc hoặc liên kết không hợp lệ.");

        var meta = input.Metadata ?? new(null,null,[],null,[],[]);
        if (meta.ModuleId.HasValue && !meta.ProductId.HasValue || meta.TagIds?.Length > 10
            || meta.AppliedVersions is { } versions && (versions.Length > 300 || versions.Contains('\0'))
            || !ValidMetadata(meta.ErrorCodes,100) || !ValidMetadata(meta.AlternativePhrases,200))
            return Invalid("invalid_metadata","Danh mục hoặc thông tin phân loại không hợp lệ.");
        var refs = input.AttachmentRefs ?? [];
        if (refs.Length > 40 || refs.Any(file => file is null || file.AttachmentId == Guid.Empty
            || file.Section is not ("description" or "resolution") || file.Position < 0 || file.Caption is { } caption
            && (caption.Length > 300 || caption.Contains('\0')))
            || refs.Select(file => (file.AttachmentId,file.Section)).Distinct().Count() != refs.Length)
            return Invalid("invalid_attachments","Tham chiếu đính kèm không hợp lệ.");
        var normalized = meta with {
            TagIds = meta.TagIds?.Distinct().ToArray() ?? [],
            AppliedVersions = meta.AppliedVersions?.Trim(),
            ErrorCodes = Normalize(meta.ErrorCodes),
            AlternativePhrases = Normalize(meta.AlternativePhrases)
        };
        try
        {
            return Result(await store.SaveAsync(code,SessionAuthentication.Current(context)!.User.Id,
                input with { Title=title,Metadata=normalized,AttachmentRefs=refs },description,resolution,ct));
        }
        catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.ForeignKeyViolation)
        {
            return Invalid("invalid_draft_references","Danh mục, nhãn hoặc tệp của bản nháp không còn hợp lệ.");
        }
    }

    private static bool ValidTitle(string title) => !title.Contains('\0') && title.EnumerateRunes().Take(201).Count() <= 200;
    private static bool ValidMetadata(string[]? values,int limit) =>
        values is null || values.Length <= 20 && values.All(value => value is not null && value.Trim().Length <= limit && !value.Contains('\0'));
    private static string[] Normalize(string[]? values) =>
        values?.Select(value => value.Trim()).Where(value => value.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray() ?? [];
    private static bool ValidVersions(Guid id,string? draft,string? article) => id != Guid.Empty && ValidVersion(draft) && ValidVersion(article);

    private static bool ValidVersion(string? token)
    {
        Span<byte> buffer=stackalloc byte[8];
        return token is { Length:12 } && Convert.TryFromBase64String(token,buffer,out var bytes) && bytes == 8
            && BinaryPrimitives.ReadInt64BigEndian(buffer)>0 && Convert.ToBase64String(buffer)==token;
    }

    private static IResult Result(DraftResult result)
    {
        if (result.Status == 204) return Results.NoContent();
        if (result.Json is not null) return Results.Text(result.Json,"application/json",statusCode:result.Status);
        var message = result.Error switch
        {
            "article_not_found" => "Không tìm thấy bài viết.",
            "concurrency_conflict" => "Bản nháp đã thay đổi. Hãy đối chiếu bản trên máy chủ.",
            "idempotency_conflict" => "Mã yêu cầu đã được dùng cho nội dung khác.",
            "idempotency_expired" => "Mã yêu cầu đã quá hạn. Kiểm tra danh sách trước khi tạo bài.",
            "archived_article" => "Cần phục hồi bài đã lưu trữ trước khi soạn.",
            "working_draft_exists" => "Bài đã có bản nháp đang soạn.",
            "publication_confirmation_required" => "Hãy xác nhận kiểm tra nội dung và phục hồi nếu có.",
            "publication_incomplete" => "Cần tiêu đề, mô tả lỗi và phương án xử lý trước khi xuất bản.",
            "invalid_metadata" => "Danh mục đã ngừng dùng hoặc phân hệ không thuộc sản phẩm đã chọn.",
            "invalid_replacement" => "Bài thay thế phải là một bài khác đang công khai.",
            _ => "Tham chiếu đính kèm không hợp lệ."
        };
        return AuthEndpoints.Error(result.Status,result.Error!,message);
    }

    private static IResult Invalid(string code,string message) => AuthEndpoints.Error(422,code,message);
    private sealed record CreateInput(string? Title);
    private sealed record ArticleVersion([property:System.Text.Json.Serialization.JsonPropertyName("articleVersion")] string? Version);
}
