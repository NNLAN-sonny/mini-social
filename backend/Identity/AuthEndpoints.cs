using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;

namespace MiniSocial.Api.Identity;

internal static class AuthEndpoints
{
    internal const string ReadyAdmin = "ReadyAdmin";
    private const string LoginRateLimit = "auth-login";

    internal static void AddSessionAuth(this WebApplicationBuilder builder)
    {
        builder.Services.AddSingleton(TimeProvider.System);
        builder.Services.AddSingleton<AuthStore>();
        builder.Services.AddAuthentication(SessionAuthentication.SchemeName)
            .AddScheme<AuthenticationSchemeOptions, SessionAuthentication>(SessionAuthentication.SchemeName, _ => { });
        builder.Services.AddAuthorization(options =>
        {
            options.DefaultPolicy = new AuthorizationPolicyBuilder()
                .RequireAuthenticatedUser()
                .RequireAssertion(context => context.Resource is HttpContext http
                    && SessionAuthentication.Current(http) is { User.MustChangePassword: false })
                .Build();
            options.FallbackPolicy = options.DefaultPolicy;
            options.AddPolicy(ReadyAdmin,
                policy => policy.Combine(options.DefaultPolicy).RequireRole("Admin"));
            options.AddPolicy(SessionAuthentication.AllowPasswordChange,
                policy => policy.RequireAuthenticatedUser());
        });
        builder.Services.AddAntiforgery(options =>
        {
            options.HeaderName = "X-CSRF-TOKEN";
            options.Cookie.Name = "mini_social_csrf";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Lax;
            options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
                ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
        });
        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = 429;
            options.AddPolicy(LoginRateLimit, context => RateLimitPartition.GetFixedWindowLimiter(
                context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 20,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                    AutoReplenishment = true
                }));
            options.AddPolicy("article-search", context => RateLimitPartition.GetFixedWindowLimiter(
                SessionAuthentication.Current(context)?.User.Id.ToString() ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 30, Window = TimeSpan.FromMinutes(1), QueueLimit = 0, AutoReplenishment = true
                }));
            options.OnRejected = async (rejection, _) =>
            {
                if (rejection.Lease.TryGetMetadata(MetadataName.RetryAfter, out var delay))
                {
                    rejection.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(delay.TotalSeconds))
                        .ToString(System.Globalization.CultureInfo.InvariantCulture);
                }
                await Error(429, "rate_limited", "Quá nhiều lần thử. Vui lòng thử lại sau.").ExecuteAsync(rejection.HttpContext);
            };
        });
    }

    internal static void MapSessionAuth(this WebApplication app)
    {
        var group = app.MapGroup("/api/v1/auth").AddEndpointFilter(CheckCsrfAsync);
        group.MapGet("/csrf", (HttpContext context, IAntiforgery antiforgery) =>
        {
            var tokens = antiforgery.GetAndStoreTokens(context);
            return Results.Ok(new { tokens.HeaderName, Token = tokens.RequestToken });
        }).AllowAnonymous();
        group.MapPost("/login", LoginAsync).AllowAnonymous().RequireRateLimiting(LoginRateLimit);
        group.MapGet("/me", (HttpContext context) => Results.Ok(SessionAuthentication.Current(context)!.User))
            .RequireAuthorization(SessionAuthentication.AllowPasswordChange);
        group.MapPost("/change-password", ChangePasswordAsync).RequireAuthorization(SessionAuthentication.AllowPasswordChange);
        group.MapPost("/logout", LogoutAsync).AllowAnonymous();
    }

    internal static async ValueTask<object?> CheckCsrfAsync(EndpointFilterInvocationContext invocation, EndpointFilterDelegate next)
    {
        var context = invocation.HttpContext;
        context.Response.Headers.CacheControl = "private, no-store";
        if (HttpMethods.IsPost(context.Request.Method) || HttpMethods.IsPatch(context.Request.Method)
            || HttpMethods.IsPut(context.Request.Method) || HttpMethods.IsDelete(context.Request.Method))
        {
            try
            {
                await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
            }
            catch (AntiforgeryValidationException)
            {
                return Error(403, "csrf_invalid", "Phiên xác nhận đã hết hạn. Vui lòng thử lại.");
            }
        }
        return await next(invocation);
    }

    private static async Task<IResult> LoginAsync(
        LoginInput input, AuthStore store, HttpContext context, IWebHostEnvironment environment)
    {
        if (input.LoginName is not { Length: > 0 and <= 254 } || string.IsNullOrWhiteSpace(input.LoginName)
            || input.Password is not { Length: > 0 and <= 128 })
        {
            return Error(401, "invalid_credentials", "Email hoặc mật khẩu không hợp lệ.");
        }
        var session = await store.LoginAsync(input.LoginName, input.Password,
            SessionAuthentication.Current(context)?.Id, context.RequestAborted);
        if (session is null)
        {
            return Error(401, "invalid_credentials", "Email hoặc mật khẩu không hợp lệ.");
        }

        SessionAuthentication.SetCookie(context, environment, session.Token);
        return Results.Ok(new { User = session.User, session.User.MustChangePassword });
    }

    private static async Task<IResult> ChangePasswordAsync(
        PasswordInput input, AuthStore store, HttpContext context, IWebHostEnvironment environment)
    {
        if (input.NewPassword is not { Length: >= 12 and <= 128 } || input.CurrentPassword == input.NewPassword)
        {
            return Error(422, "invalid_new_password", "Mật khẩu mới cần khác mật khẩu hiện tại và có từ 12 đến 128 ký tự.");
        }
        if (input.CurrentPassword is not { Length: > 0 and <= 128 })
        {
            return Error(422, "invalid_current_password", "Mật khẩu hiện tại không hợp lệ.");
        }
        var result = await store.ChangePasswordAsync(SessionAuthentication.Current(context)!,
            input.CurrentPassword, input.NewPassword, context.RequestAborted);
        if (result.Failure == PasswordChangeFailure.Expired)
        {
            return Error(401, "session_required", "Phiên đã hết hạn. Hãy đăng nhập lại.");
        }
        if (result.Session is null)
        {
            return Error(422, "invalid_current_password", "Mật khẩu hiện tại không hợp lệ.");
        }
        SessionAuthentication.SetCookie(context, environment, result.Session.Token);
        return Results.Ok(result.Session.User);
    }

    private static async Task<IResult> LogoutAsync(AuthStore store, HttpContext context, IWebHostEnvironment environment)
    {
        if (SessionAuthentication.Current(context) is { } session)
        {
            await store.LogoutAsync(session.Id, context.RequestAborted);
        }
        SessionAuthentication.DeleteCookie(context, environment);
        return Results.NoContent();
    }

    internal static IResult Error(int status, string code, string title) =>
        Results.Problem(statusCode: status, title: title, extensions: new Dictionary<string, object?> { ["code"] = code });

    private sealed record LoginInput(string? LoginName, string? Password);
    private sealed record PasswordInput(string? CurrentPassword, string? NewPassword);
}
