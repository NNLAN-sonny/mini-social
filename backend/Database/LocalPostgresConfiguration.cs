using Npgsql;

namespace MiniSocial.Api.Database;

internal static class LocalPostgresConfiguration
{
    internal static void AddLocalPostgres(this WebApplicationBuilder builder)
    {
        if (!builder.Environment.IsDevelopment()
            || !string.IsNullOrWhiteSpace(builder.Configuration.GetConnectionString("Postgres")))
        {
            return;
        }

        var path = Path.Combine(builder.Environment.ContentRootPath, ".env");
        if (!File.Exists(path))
        {
            return;
        }

        var values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var line in File.ReadLines(path))
        {
            var entry = line.Trim();
            if (entry.Length == 0 || entry.StartsWith('#'))
            {
                continue;
            }

            if (entry.StartsWith("export ", StringComparison.Ordinal))
            {
                entry = entry[7..].TrimStart();
            }

            var separator = entry.IndexOf('=');
            if (separator < 1)
            {
                continue;
            }

            var value = entry[(separator + 1)..].Trim();
            if (value.Length >= 2 && value[0] is '"' or '\'' && value[0] == value[^1])
            {
                value = value[1..^1];
            }
            values[entry[..separator].Trim()] = value;
        }

        if (!values.TryGetValue("url", out var url)
            || !values.TryGetValue("username", out var username)
            || !values.TryGetValue("password", out var password)
            || string.IsNullOrWhiteSpace(username))
        {
            throw new InvalidOperationException("Set url, username and password in the backend .env file.");
        }

        if (url.StartsWith("jdbc:", StringComparison.OrdinalIgnoreCase))
        {
            url = url[5..];
        }

        if (!Uri.TryCreate(url, UriKind.Absolute, out var address) || address.Scheme is not ("postgres" or "postgresql")
            || string.IsNullOrWhiteSpace(address.Host) || address.AbsolutePath.Trim('/').Length == 0)
        {
            throw new InvalidOperationException("Set a PostgreSQL URL with a host and database in the backend .env file.");
        }

        var connection = new NpgsqlConnectionStringBuilder
        {
            Host = address.DnsSafeHost,
            Port = address.Port > 0 ? address.Port : 5432,
            Database = Uri.UnescapeDataString(address.AbsolutePath[1..]),
            Username = username,
            Password = password
        };

        var query = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(address.Query);
        if (query.TryGetValue("sslmode", out var sslMode))
        {
            connection.SslMode = sslMode.ToString().ToLowerInvariant() switch
            {
                "disable" => SslMode.Disable,
                "allow" => SslMode.Allow,
                "prefer" => SslMode.Prefer,
                "require" => SslMode.Require,
                "verify-ca" => SslMode.VerifyCA,
                "verify-full" => SslMode.VerifyFull,
                _ => throw new InvalidOperationException("Set a supported PostgreSQL sslmode in the backend .env file.")
            };
        }
        else if (query.TryGetValue("ssl", out var ssl) && (ssl.ToString() is "" or "true"))
        {
            connection.SslMode = SslMode.VerifyFull;
        }

        if (query.TryGetValue("sslrootcert", out var rootCert))
        {
            connection.RootCertificate = rootCert.ToString();
        }
        if (query.TryGetValue("sslcert", out var clientCert))
        {
            connection.SslCertificate = clientCert.ToString();
        }
        if (query.TryGetValue("sslkey", out var key))
        {
            connection.SslKey = key.ToString();
        }
        if (query.TryGetValue("sslpassword", out var keyPassword))
        {
            connection.SslPassword = keyPassword.ToString();
        }

        builder.Configuration["ConnectionStrings:Postgres"] = connection.ConnectionString;
    }
}
