using System.Diagnostics;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using MiniSocial.Api.Operations;
using MiniSocial.Api.Database;
using MiniSocial.Api.Identity;
using MiniSocial.Api.Articles;

var initializeDatabase = args.Contains("--initialize-database", StringComparer.Ordinal);
var verifyDatabase = args.Contains("--verify-database", StringComparer.Ordinal);
var hostArgs = args.Where(arg => arg is not ("--initialize-database" or "--verify-database")).ToArray();
var builder = WebApplication.CreateBuilder(hostArgs);
builder.AddLocalPostgres();

if (initializeDatabase || verifyDatabase)
{
    if (!builder.Environment.IsDevelopment() || initializeDatabase == verifyDatabase)
    {
        throw new InvalidOperationException("Choose one database command in Development.");
    }

    var connectionString = builder.Configuration.GetConnectionString("Postgres")
        ?? throw new InvalidOperationException("Configure the PostgreSQL connection first.");
    var storageRoot = Path.Combine(builder.Environment.ContentRootPath, ".local-storage");
    var database = new DatabaseBootstrap(connectionString, storageRoot, builder.Configuration["Seed:Password"]);

    try
    {
        if (initializeDatabase)
        {
            await database.InitializeAsync();
            Console.WriteLine("Migration and sample data are ready.");
        }
        else
        {
            await database.VerifyAsync();
            Console.WriteLine("Database verification passed.");
        }
    }
    catch (Npgsql.PostgresException exception)
    {
        Console.Error.WriteLine($"Database command failed (SQLSTATE {exception.SqlState}): {exception.MessageText}");
        Environment.ExitCode = 1;
    }

    return;
}

builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
    {
        context.ProblemDetails.Extensions["traceId"] =
            Activity.Current?.Id ?? context.HttpContext.TraceIdentifier;

        if (context.ProblemDetails.Status is 404 or 500 or 503)
        {
            context.ProblemDetails.Extensions.TryAdd(
                "code", context.ProblemDetails.Status switch { 404 => "not_found", 503 => "service_unavailable", _ => "internal_error" });
        }
    };
});

builder.Services.AddHealthChecks()
    .AddCheck<PostgresHealthCheck>("postgresql", timeout: TimeSpan.FromSeconds(5));

builder.AddSessionAuth();
builder.Services.AddSingleton<ArticleDraftStore>();
builder.Services.AddSingleton<AttachmentStorage>();
if (builder.Environment.IsDevelopment()) builder.Services.AddHostedService<LocalAttachmentWorker>();

var app = builder.Build();

app.UseExceptionHandler(new ExceptionHandlerOptions
{
    StatusCodeSelector = exception => exception is Npgsql.NpgsqlException ? 503 : 500
});
app.UseRouting();
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api"))
    {
        context.Response.Headers.CacheControl = "private, no-store";
    }
    await next(context);
});
app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();
app.MapSessionAuth();
app.MapAdminAccounts();
app.MapArticleDrafts();
app.MapCatalog();
app.MapArticleSearch();
if (app.Environment.IsDevelopment()) app.MapAttachments();
app.UseStatusCodePages();

app.MapHealthChecks("/health/live", new HealthCheckOptions
{
    Predicate = _ => false
}).AllowAnonymous();

if (app.Environment.IsDevelopment())
{
    app.MapHealthChecks("/health/ready").AllowAnonymous();
}

app.Run();
