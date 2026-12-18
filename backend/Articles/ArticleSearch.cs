using System.Globalization;
using System.Text.RegularExpressions;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;

namespace MiniSocial.Api.Articles;

internal static class ArticleSearch
{
    internal static void MapArticleSearch(this WebApplication app)
    {
        app.MapGet("/api/v1/catalog",(ArticleDraftStore store,CancellationToken ct)=>store.SearchCatalog(ct)).RequireAuthorization();
        app.MapGet("/api/v1/search",(HttpContext ctx,ArticleDraftStore store,IDataProtectionProvider protection,CancellationToken ct)=>
            store.Search(ctx,protection.CreateProtector("article-search-v1"),ct)).RequireAuthorization().RequireRateLimiting("article-search");
    }
}

internal sealed partial class ArticleDraftStore
{
    internal async Task<IResult> SearchCatalog(CancellationToken ct)
    {
        await using var db=await OpenAsync(ct);
        var value=await ScalarAsync(db,null,"""
            WITH current AS (SELECT r.* FROM mini_social.articles a JOIN mini_social.article_revisions r
                ON r.id=a.published_revision_id WHERE a.state='published')
            SELECT jsonb_build_object(
                'products',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) ORDER BY p.name),'[]') FROM mini_social.products p
                    WHERE p.is_active OR p.id IN (SELECT product_id FROM current)),
                'modules',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'productId',m.product_id) ORDER BY m.name),'[]')
                    FROM mini_social.modules m JOIN mini_social.products p ON p.id=m.product_id
                    WHERE m.is_active AND p.is_active OR m.id IN (SELECT module_id FROM current)),
                'tags',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY t.name),'[]') FROM mini_social.tags t
                    WHERE t.is_active OR t.id IN (SELECT rt.tag_id FROM mini_social.revision_tags rt JOIN current r ON r.id=rt.revision_id)),
                'publishers',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',u.id,'displayName',u.display_name) ORDER BY u.display_name),'[]')
                    FROM mini_social.users u WHERE u.id IN (SELECT published_by_user_id FROM current)))::text
            """,ct);
        return Results.Text((string)value!,"application/json");
    }

    private sealed record SearchCursor(string Scope,int Score,DateTime Published,int Code,DateTime Expires);
    private sealed record SearchEntry(int Code,int Score,DateTime Published,JsonElement Card);
    private static IResult SearchInvalid() => Results.Problem(statusCode:422,title:"Điều kiện tra cứu không hợp lệ.");
    private static IResult Restart() => Results.Problem(statusCode:409,title:"Vui lòng tải lại từ trang đầu.",
        extensions:new Dictionary<string,object?> {["code"]="search_restart_required"});
    private static string SearchText(string text)=>Regex.Replace(Normalized(text),@"\s+"," ").Trim();
    private static string[] SearchTokens(string text)=>Regex.Matches(text,@"[\p{L}\p{N}]+(?:[-_.][\p{L}\p{N}]+)*")
        .Select(m=>m.Value).ToArray();

    internal async Task<IResult> Search(HttpContext context,IDataProtector protector,CancellationToken ct)
    {
        var args=context.Request.Query;
        var q=args["q"].ToString().Trim();
        var names=new[]{"productId","moduleId","tagId","publishedByUserId"};
        var filters=names.Select(name=>args[name].ToString()).ToArray();
        for(var i=0;i<filters.Length;i++)
        {
            if(filters[i]=="") continue;
            if(!Guid.TryParse(filters[i],out var id)) return SearchInvalid();
            filters[i]=id.ToString();
        }
        var from=args["publishedFrom"].ToString();
        var to=args["publishedTo"].ToString();
        static bool Date(string value,out DateOnly day)=>DateOnly.TryParseExact(value,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out day);
        if(q.EnumerateRunes().Count()>300 || (q.Length==0 && filters.All(string.IsNullOrEmpty) && from=="" && to=="")
            || (!Date(from,out var start) && from!="") || (!Date(to,out var end) && to!="")
            || (from!="" && to!="" && start>end) || start==DateOnly.MinValue && from!="" || end==DateOnly.MaxValue) return SearchInvalid();
        var page=args["pageSize"].ToString();
        var size=20;
        var include=args["includeUnclassified"].ToString();
        var unclassified=false;
        if(page!="" && (!int.TryParse(page,out size) || size is <1 or >50)
            || include!="" && !bool.TryParse(include,out unclassified)) return SearchInvalid();
        var codeOnly=q.StartsWith('#');
        var codeText=codeOnly?q[1..]:q;
        var numeric=codeText.Length>0 && codeText.All(char.IsAsciiDigit);
        var code=0;
        if((codeOnly || numeric) && (!numeric || !int.TryParse(codeText,out code) || code<1)) return SearchInvalid();
        var scope=JsonSerializer.Serialize(new {q,filters,from,to,unclassified,size});
        SearchCursor? cursor=null;
        if(args.ContainsKey("cursor"))
        {
            try { cursor=JsonSerializer.Deserialize<SearchCursor>(protector.Unprotect(args["cursor"].ToString())); }
            catch (Exception e) when(e is System.Security.Cryptography.CryptographicException or JsonException or FormatException) { return Restart(); }
            if(cursor is null || cursor.Scope!=scope || cursor.Expires<DateTime.UtcNow) return Restart();
        }

        await using var db=await OpenAsync(ct);
        if(filters[0]!="" && filters[1]!="" && await ScalarAsync(db,null,
            "SELECT 1 FROM mini_social.modules WHERE id::text=@module AND product_id::text=@product",ct,
            ("module",filters[1]),("product",filters[0])) is null) return SearchInvalid();

        JsonElement? direct=null;
        JsonElement? archived=null;
        string? codeLookupStatus=null;
        if(code>0)
        {
            var lookup=await ScalarAsync(db,null,$"""
                SELECT CASE WHEN a.state='published' THEN jsonb_build_object({RevisionFields})
                    ELSE jsonb_build_object('code',a.article_code,'state','archived','message','Bài viết đã ngừng áp dụng.','url','/articles/'||a.article_code) END::text
                FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id {RevisionJoins}
                WHERE a.article_code=@code AND a.state IN ('published','archived')
                """,ct,("code",code)) as string;
            if(lookup is null) codeLookupStatus="not_found";
            else
            {
                var card=JsonSerializer.Deserialize<JsonElement>(lookup);
                if(card.TryGetProperty("state",out _)) { archived=card;codeLookupStatus="archived"; }
                else { direct=card;codeLookupStatus="found"; }
            }
        }

        var entries=new List<SearchEntry>();
        if(!codeOnly)
        {
            var aliases=new List<(string Source,string Target,string Product)>();
            using(var alias=Command(db,null,"SELECT normalized_source,normalized_expansion,coalesce(product_id::text,'') FROM mini_social.search_aliases WHERE is_active"))
            await using(var aliasRows=await alias.ExecuteReaderAsync(ct))
                while(await aliasRows.ReadAsync(ct)) aliases.Add((aliasRows.GetString(0),aliasRows.GetString(1),aliasRows.GetString(2)));

            using var cmd=Command(db,null,$"""
                SELECT a.article_code,r.published_at,r.title,r.description_text,r.resolution_text,
                    coalesce(r.product_id::text,''),r.error_codes,r.alternative_phrases,jsonb_build_object({RevisionFields})::text
                FROM mini_social.articles a JOIN mini_social.article_revisions r ON r.id=a.published_revision_id {RevisionJoins}
                WHERE a.state='published' AND (@product='' OR r.product_id::text=@product OR (@unclassified AND r.product_id IS NULL))
                  AND (@module='' OR r.module_id::text=@module)
                  AND (@tag='' OR EXISTS(SELECT 1 FROM mini_social.revision_tags WHERE revision_id=r.id AND tag_id::text=@tag))
                  AND (@publisher='' OR r.published_by_user_id::text=@publisher)
                  AND r.published_at>=@start AND r.published_at<@end
                """,("product",filters[0]),("module",filters[1]),("tag",filters[2]),("publisher",filters[3]),("unclassified",unclassified),
                ("start",from==""?DateTime.MinValue:start.ToDateTime(TimeOnly.MinValue,DateTimeKind.Utc).AddHours(-7)),
                ("end",to==""?DateTime.MaxValue:end.AddDays(1).ToDateTime(TimeOnly.MinValue,DateTimeKind.Utc).AddHours(-7)));
            await using var rows=await cmd.ExecuteReaderAsync(ct);
            var query=SearchText(q);
            while(await rows.ReadAsync(ct))
            {
                var score=query==""?1:Rank(query,[rows.GetString(2),rows.GetString(3),rows.GetString(4)],
                    rows.GetFieldValue<string[]>(6),rows.GetFieldValue<string[]>(7),
                    aliases.Where(a=>a.Product=="" || a.Product==rows.GetString(5)).Select(a=>(a.Source,a.Target)));
                if(score>0) entries.Add(new(rows.GetInt32(0),score,rows.GetDateTime(1),JsonSerializer.Deserialize<JsonElement>(rows.GetString(8))));
            }
        }

        var sorted=entries.OrderByDescending(e=>e.Score).ThenByDescending(e=>e.Published).ThenByDescending(e=>e.Code);
        var slice=sorted.Where(e=>cursor is null || (e.Score,e.Published,e.Code).CompareTo((cursor.Score,cursor.Published,cursor.Code))<0)
            .Take(size+1).ToArray();
        var last=slice.Length>size?slice[size-1]:null;
        var nextCursor=last is null?null:protector.Protect(JsonSerializer.Serialize(new SearchCursor(scope,last.Score,last.Published,last.Code,DateTime.UtcNow.AddMinutes(15))));
        return Results.Json(new {query=q,mode=codeOnly?"code":"lexical",message=(string?)null,codeLookupStatus,directArticle=direct,
            archivedArticle=archived,results=slice.Take(size).Select(e=>e.Card),totalCandidates=entries.Count,nextCursor,requestId=context.TraceIdentifier});
    }

    private static int Rank(string query,string[] fields,string[] errors,string[] phrases,IEnumerable<(string Source,string Target)> aliases)
    {
        var variants=aliases.Where(a=>ContainsPhrase(query,a.Source)).Select(a=>
            Regex.Replace(query,@"(?<![\p{L}\p{N}])"+Regex.Escape(a.Source)+@"(?![\p{L}\p{N}])",_=>a.Target)).Prepend(query).Distinct();
        var score=0;
        foreach(var variant in variants)
        {
            var words=SearchTokens(variant);
            if(words.Length==0) continue;
            for(var i=0;i<fields.Length;i++)
            {
                var field=SearchTokens(SearchText(fields[i]));
                if(words.All(field.Contains)) score=Math.Max(score,30-i);
                else if(words.All(w=>field.Contains(w) || (w.Length>=4 && w.All(char.IsLetter) &&
                    field.Any(f=>f.All(char.IsLetter) && OneEdit(w,f))))) score=Math.Max(score,10-i);
            }
            if(errors.Any(e=>SearchText(e)==variant) || phrases.Any(p=>ContainsPhrase(SearchText(p),variant))) score=Math.Max(score,27);
        }
        return score;
    }

    private static bool ContainsPhrase(string text,string phrase)=>Regex.IsMatch(text,@"(?<![\p{L}\p{N}])"+Regex.Escape(phrase)+@"(?![\p{L}\p{N}])");

    private static bool OneEdit(string a,string b)
    {
        if(Math.Abs(a.Length-b.Length)>1) return false;
        if(a.Length>b.Length) (a,b)=(b,a);
        var i=0;
        while(i<a.Length && a[i]==b[i]) i++;
        if(i==a.Length) return true;
        return a.Length==b.Length?a.AsSpan(i+1).SequenceEqual(b.AsSpan(i+1)):a.AsSpan(i).SequenceEqual(b.AsSpan(i+1));
    }
}
