using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using MiniSocial.Api.Identity;
using Npgsql;

namespace MiniSocial.Api.Articles;

internal sealed record CatalogEdit(string? Name, Guid? ProductId, string? SourcePhrase, string? ExpansionPhrase,
    bool? IsActive, string? RowVersion);

internal static class CatalogEndpoints
{
    internal static void MapCatalog(this WebApplication app)
    {
        var admin = app.MapGroup("/api/v1/admin").RequireAuthorization(AuthEndpoints.ReadyAdmin)
            .AddEndpointFilter(AuthEndpoints.CheckCsrfAsync);
        foreach (var table in new[] { "products", "modules", "tags", "search_aliases" })
        {
            var path = table == "search_aliases" ? "/search-aliases" : "/catalog/" + table;
            admin.MapGet(path, (string? q, Guid? productId, bool? includeInactive, int? page, int? pageSize,
                ArticleDraftStore store, CancellationToken ct) => store.ListCatalog(table,q,productId,includeInactive??false,page??1,pageSize??20,ct));
            admin.MapPost(path, (CatalogEdit input, HttpContext ctx, ArticleDraftStore store, CancellationToken ct) =>
                store.EditCatalog(table,null,input,SessionAuthentication.Current(ctx)!.User.Id,ct));
            admin.MapPatch(path+"/{id:guid}", (Guid id,CatalogEdit input,HttpContext ctx,ArticleDraftStore store,CancellationToken ct) =>
                store.EditCatalog(table,id,input,SessionAuthentication.Current(ctx)!.User.Id,ct));
        }
    }
}

internal sealed partial class ArticleDraftStore
{
    private static string Projection(string table)
    {
        var fields = table == "search_aliases"
            ? "'sourcePhrase',source_phrase,'expansionPhrase',expansion_phrase,'updatedAt',updated_at,'updatedBy',updated_by_user_id"
            : "'name',name";
        var scope = table is "modules" or "search_aliases" ? "product_id" : "null";
        return $"jsonb_build_object('id',id,'isActive',is_active,'rowVersion',encode(int8send(row_version),'base64'),'productId',{scope},{fields})";
    }

    private static string Normalized(string s) => string.Concat(s.Normalize(NormalizationForm.FormD)
        .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)).ToLowerInvariant().Replace('đ','d');

    private static IResult CatalogError(int status,string code,string title) =>
        Results.Problem(statusCode:status,title:title,extensions:new Dictionary<string,object?> {["code"]=code});

    internal async Task<IResult> ListCatalog(string table,string? query,Guid? product,bool inactive,int page,int size,CancellationToken ct)
    {
        if (page<1 || size is <1 or >100 || query?.Length>300)
            return CatalogError(422,"invalid_query","Tham số danh mục không hợp lệ.");
        var name = table=="search_aliases" ? "normalized_source || ' ' || normalized_expansion" : "normalized_name";
        var scope = table is "modules" or "search_aliases" ? "AND (@product='' OR product_id::text=@product)" : "";
        await using var conn = await OpenAsync(ct);
        var json = await ScalarAsync(conn,null,$"""
            WITH filtered AS (SELECT {Projection(table)} AS item, {name} AS label,id FROM mini_social.{table}
                WHERE (@inactive OR is_active) AND strpos({name},@q)>0 {scope}),
            items AS (SELECT * FROM filtered ORDER BY label,id LIMIT @size OFFSET @offset)
            SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(item ORDER BY label,id) FROM items),'[]'),
                'page',@page,'pageSize',@size,'total',(SELECT count(*) FROM filtered))::text
            """,ct,("inactive",inactive),("q",Normalized(query?.Trim()??"")),("product",product?.ToString()??""),
            ("size",size),("offset",(long)(page-1)*size),("page",page));
        return Results.Text((string)json!,"application/json");
    }

    internal async Task<IResult> EditCatalog(string table,Guid? id,CatalogEdit input,Guid actor,CancellationToken ct)
    {
        bool alias = table=="search_aliases";
        string Clean(string? s) => Regex.Replace(s?.Trim()??"", @"\s+", " ");
        var name = Clean(alias ? input.SourcePhrase : input.Name);
        var target = Clean(input.ExpansionPhrase);
        var normalized = Normalized(name);
        var expansion = Normalized(target);
        bool Code(string s) => s.StartsWith('#') || Regex.IsMatch(s,@"^(?:[a-z][a-z0-9]*[-_ ]?)?\d+(?:[-_.][a-z0-9]+)*$",RegexOptions.IgnoreCase);
        if (name.Length==0 || name.Length>(alias?200:100) || name.Contains('\0')
            || alias && (target.Length is 0 or >200 || target.Contains('\0') || normalized==expansion || Code(name) || Code(target))
            || !id.HasValue && table=="modules" && input.ProductId is null)
            return CatalogError(422,"invalid_catalog","Tên, cụm từ hoặc sản phẩm không hợp lệ.");
        if (id.HasValue && (input.IsActive is null || input.RowVersion is not { Length:12 } version
            || !Convert.TryFromBase64String(version,new byte[8],out var length) || length!=8))
            return CatalogError(422,"invalid_version","Cần phiên bản danh mục hợp lệ.");

        await using var conn = await OpenAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);
        if (!id.HasValue && input.ProductId.HasValue && table is ("modules" or "search_aliases"))
        {
            var parent = await ScalarAsync(conn,tx,"SELECT id FROM mini_social.products WHERE id=@id AND is_active FOR SHARE",
                ct,("id",input.ProductId.Value));
            if (parent is null) return CatalogError(422,"invalid_product","Chọn sản phẩm đang sử dụng.");
        }
        var cols = alias ? "source_phrase,normalized_source,expansion_phrase,normalized_expansion,updated_by_user_id"
            : "name,normalized_name";
        var vals = alias ? "@name,@normalized,@target,@expansion,@actor" : "@name,@normalized";
        var update = alias ? "source_phrase=@name,normalized_source=@normalized,expansion_phrase=@target,normalized_expansion=@expansion,updated_by_user_id=@actor,updated_at=now()"
            : "name=@name,normalized_name=@normalized";
        bool scoped = table is "search_aliases" or "modules";
        var scope = scoped ? " AND (@product='' OR product_id::text=@product)" : "";
        var sql = id.HasValue
            ? $"UPDATE mini_social.{table} SET {update},is_active=@active,row_version=row_version+1 WHERE id=@id AND encode(int8send(row_version),'base64')=@version{scope}"
            : $"INSERT INTO mini_social.{table}(id,{cols}{(scoped?",product_id":"")}) VALUES(@id,{vals}{(scoped?",nullif(@product,'')::uuid":"")})";
        try
        {
            var result = await ScalarAsync(conn,tx,sql+" RETURNING "+Projection(table)+"::text",ct,
                ("id",id??Guid.NewGuid()),("name",name),("normalized",normalized),("target",target),("expansion",expansion),
                ("actor",actor),("active",input.IsActive??true),("version",input.RowVersion??""),("product",input.ProductId?.ToString()??""));
            if (result is null) return CatalogError(409,"concurrency_conflict","Danh mục đã thay đổi. Hãy tải lại trang.");
            await tx.CommitAsync(ct);
            return Results.Text((string)result,"application/json",statusCode:id.HasValue?200:201);
        }
        catch (PostgresException ex) when (ex.SqlState==PostgresErrorCodes.UniqueViolation)
        {
            return CatalogError(409,"duplicate_catalog","Mục này đã tồn tại trong phạm vi đã chọn.");
        }
    }
}
