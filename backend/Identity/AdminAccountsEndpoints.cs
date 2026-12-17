using System.Buffers.Binary;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.WebUtilities;

namespace MiniSocial.Api.Identity;

internal static class AdminAccountsEndpoints
{
    internal const string Policy = "AdminAccountManagement";

    internal static void MapAdminAccounts(this WebApplication app)
    {
        var group = app.MapGroup("/api/v1/admin/users")
            .RequireAuthorization(Policy)
            .AddEndpointFilter(AuthEndpoints.CheckCsrfAsync);
        group.MapGet("", ListAsync);
        group.MapPost("", CreateAsync);
        group.MapPatch("/{id:guid}", RenameAsync);
        group.MapPost("/{id:guid}/disable", (Guid id, VersionInput input, AuthStore store, HttpContext context) =>
            UpdateAsync(id, input.RowVersion, AccountAction.Disable, null, store, context));
        group.MapPost("/{id:guid}/enable", (Guid id, VersionInput input, AuthStore store, HttpContext context) =>
            UpdateAsync(id, input.RowVersion, AccountAction.Enable, null, store, context));
        group.MapPost("/{id:guid}/reset-password", (Guid id, VersionInput input, AuthStore store, HttpContext context) =>
            UpdateAsync(id, input.RowVersion, AccountAction.ResetPassword, TemporaryPassword(), store, context));
    }

    private static async Task<IResult> ListAsync(string? q, string? state, int? page, int? pageSize,
        AuthStore store, HttpContext context)
    {
        var query = q?.Trim() ?? "";
        if (query.Length > 254 || page is < 1 || pageSize is < 1 or > 50
            || state is not (null or "active" or "disabled" or "temporarily_locked"))
        {
            return AuthEndpoints.Error(422, "invalid_account_filters", "Bộ lọc tài khoản không hợp lệ.");
        }
        return Results.Ok(await store.ListAccountsAsync(query, state, page ?? 1, pageSize ?? 20, context.RequestAborted));
    }

    private static async Task<IResult> CreateAsync(CreateInput input, AuthStore store, HttpContext context)
    {
        var loginName = input.LoginName?.Trim();
        var name = input.DisplayName?.Trim();
        if (input.Role is not ("Admin" or "Viewer"))
        {
            return AuthEndpoints.Error(422, "invalid_role", "Chọn vai trò Admin hoặc Viewer.");
        }
        if (loginName is not { Length: > 0 and <= 254 } || !MailAddress.TryCreate(loginName, out var email)
            || email.Address != loginName || !email.Host.Contains('.') || name is not { Length: > 0 and <= 100 })
        {
            return AuthEndpoints.Error(422, "invalid_account", "Nhập email và tên hiển thị hợp lệ.");
        }

        var password = input.Role == "Admin" ? "admin@123" : "viewer@123";
        var result = await store.CreateAccountAsync(SessionAuthentication.Current(context)!,
            loginName, name, input.Role, password, context.RequestAborted);
        return result.Account is { } account
            ? Results.Json(new { Account = account, TemporaryPassword = password, ExpiresAt = account.TemporaryPasswordExpiresAt },
                statusCode: StatusCodes.Status201Created)
            : Failure(result.Failure);
    }

    private static Task<IResult> RenameAsync(Guid id, RenameInput input, AuthStore store, HttpContext context)
    {
        if (input.Extra is { Count: > 0 } || input.DisplayName?.Trim() is not { Length: > 0 and <= 100 } name)
        {
            return Task.FromResult(AuthEndpoints.Error(422, "invalid_account_update", "Chỉ sửa được tên hiển thị từ 1 đến 100 ký tự."));
        }
        return UpdateAsync(id, input.RowVersion, AccountAction.Rename, name, store, context);
    }

    private static async Task<IResult> UpdateAsync(Guid id, string? rowVersion, AccountAction action, string? value,
        AuthStore store, HttpContext context)
    {
        if (!ValidVersion(rowVersion))
        {
            return AuthEndpoints.Error(422, "invalid_row_version", "Phiên bản tài khoản không hợp lệ.");
        }
        var result = await store.UpdateAccountAsync(SessionAuthentication.Current(context)!, id, rowVersion!, action,
            value, context.RequestAborted);
        if (result.Account is not { } account) return Failure(result.Failure);
        return action == AccountAction.ResetPassword
            ? Results.Ok(new { Account = account, TemporaryPassword = value, ExpiresAt = account.TemporaryPasswordExpiresAt })
            : Results.Ok(account);
    }

    private static bool ValidVersion(string? token)
    {
        Span<byte> bytes = stackalloc byte[sizeof(long)];
        return token is { Length: 12 }
            && Convert.TryFromBase64String(token, bytes, out var written)
            && written == bytes.Length && BinaryPrimitives.ReadInt64BigEndian(bytes) > 0
            && Convert.ToBase64String(bytes) == token;
    }

    private static string TemporaryPassword() => WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(24));

    private static IResult Failure(AccountFailure failure) => failure switch
    {
        AccountFailure.SessionExpired => AuthEndpoints.Error(401, "session_required", "Phiên đã hết hiệu lực."),
        AccountFailure.Missing => AuthEndpoints.Error(404, "account_not_found", "Không tìm thấy tài khoản."),
        AccountFailure.Duplicate => AuthEndpoints.Error(409, "duplicate_login_name", "Email này đã có tài khoản."),
        AccountFailure.Stale => AuthEndpoints.Error(409, "concurrency_conflict", "Tài khoản đã thay đổi. Hãy tải lại."),
        AccountFailure.LastAdmin => AuthEndpoints.Error(409, "last_active_admin", "Cần giữ ít nhất một Admin hoạt động."),
        _ => throw new ArgumentOutOfRangeException(nameof(failure))
    };

    private sealed record CreateInput(string? LoginName, string? DisplayName, string? Role);
    private sealed record VersionInput(string? RowVersion);
    private sealed record RenameInput(string? DisplayName, string? RowVersion)
    {
        [JsonExtensionData]
        public Dictionary<string, JsonElement>? Extra { get; init; }
    }
}
