using System.Globalization;
using System.Net;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;

namespace MiniSocial.Api.Identity;

internal sealed class SessionAuthentication(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    AuthStore store,
    IWebHostEnvironment environment) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    internal const string SchemeName = "PostgresSession";
    internal const string AllowPasswordChange = "AllowPasswordChange";
    private const string CookieName = "mini_social_session";
    private static readonly object SessionKey = new();

    internal static AuthSession? Current(HttpContext context) => context.Items[SessionKey] as AuthSession;

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!Request.Cookies.TryGetValue(CookieName, out var token) || token.Length != 43)
        {
            return AuthenticateResult.NoResult();
        }

        byte[] bytes;
        try
        {
            bytes = WebEncoders.Base64UrlDecode(token);
        }
        catch (FormatException)
        {
            return AuthenticateResult.NoResult();
        }

        if (bytes.Length != 32 || WebEncoders.Base64UrlEncode(bytes) != token)
        {
            return AuthenticateResult.NoResult();
        }

        var (session, elapsed) = await store.FindSessionAsync(SHA256.HashData(bytes), Context.RequestAborted);
        if (environment.IsDevelopment())
        {
            Response.Headers.Append("Server-Timing", $"session-db;dur={elapsed.ToString("F2", CultureInfo.InvariantCulture)}");
        }
        if (session is null)
        {
            return AuthenticateResult.NoResult();
        }

        Context.Items[SessionKey] = session;
        var identity = new ClaimsIdentity([
            new Claim(ClaimTypes.NameIdentifier, session.User.Id.ToString()),
            new Claim(ClaimTypes.Name, session.User.LoginName),
            new Claim(ClaimTypes.Role, session.User.Role)
        ], SchemeName);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName));
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties) =>
        AuthEndpoints.Error(401, "session_required", "Bạn cần đăng nhập.").ExecuteAsync(Context);

    protected override Task HandleForbiddenAsync(AuthenticationProperties properties) =>
        (Current(Context)?.User.MustChangePassword == true
            ? AuthEndpoints.Error(403, "password_change_required", "Bạn cần đổi mật khẩu.")
            : AuthEndpoints.Error(403, "forbidden", "Bạn không có quyền truy cập.")).ExecuteAsync(Context);

    internal static void SetCookie(HttpContext context, IWebHostEnvironment environment, string token) =>
        context.Response.Cookies.Append(CookieName, token, OptionsFor(context, environment));

    internal static void DeleteCookie(HttpContext context, IWebHostEnvironment environment) =>
        context.Response.Cookies.Delete(CookieName, OptionsFor(context, environment));

    private static CookieOptions OptionsFor(HttpContext context, IWebHostEnvironment environment)
    {
        var host = context.Request.Host.Host;
        var localHttp = environment.IsDevelopment()
            && (host == "localhost" || IPAddress.TryParse(host, out var address) && IPAddress.IsLoopback(address))
            && context.Connection.RemoteIpAddress is { } remote && IPAddress.IsLoopback(remote);
        return new CookieOptions
        {
            HttpOnly = true,
            Secure = context.Request.IsHttps || !localHttp,
            SameSite = SameSiteMode.Lax,
            Path = "/api"
        };
    }
}
