using System.Diagnostics;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Npgsql;

namespace MiniSocial.Api.Identity;

internal sealed record AuthUser(Guid Id, string LoginName, string DisplayName, string Role, bool MustChangePassword);
internal sealed record AuthSession(Guid Id, AuthUser User);
internal sealed record NewSession(AuthUser User, string Token);
internal enum PasswordChangeFailure { None, Expired, InvalidPassword }

internal sealed partial class AuthStore(IConfiguration configuration, TimeProvider clock) : IDisposable
{
    private static readonly TimeSpan LockWindow = TimeSpan.FromMinutes(15);
    private static readonly PasswordHasher<object> Hasher = new();
    private static readonly object HashContext = new();
    private static readonly string DummyHash = Hasher.HashPassword(
        HashContext, Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));
    private readonly Lazy<NpgsqlDataSource> dataSource = new(() => NpgsqlDataSource.Create(
        configuration.GetConnectionString("Postgres") ?? throw new NpgsqlException("PostgreSQL is not configured.")));

    public void Dispose()
    {
        if (dataSource.IsValueCreated) dataSource.Value.Dispose();
    }

    internal async Task<(AuthSession? Session, double Milliseconds)> FindSessionAsync(
        byte[] ticketHash, CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.Value.OpenConnectionAsync(cancellationToken);
        const string sql = """
            UPDATE mini_social.user_sessions s
            SET last_seen_at = statement_timestamp()
            FROM mini_social.users u JOIN mini_social.user_roles ur ON ur.user_id = u.id
                 JOIN mini_social.roles r ON r.id = ur.role_id
            WHERE s.ticket_hash = @hash AND s.user_id = u.id AND u.is_active
              AND s.security_version = u.security_version AND s.revoked_at IS NULL
              AND s.last_seen_at > statement_timestamp() - interval '30 minutes'
              AND s.absolute_expires_at > statement_timestamp()
              AND (NOT u.must_change_password OR u.temp_password_expires_at > statement_timestamp())
            RETURNING u.id, u.login_name, u.display_name, r.name, u.must_change_password, s.id
            """;
        await using var command = new NpgsqlCommand(sql, connection);
        command.Parameters.AddWithValue("hash", ticketHash);
        var started = Stopwatch.GetTimestamp();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var session = await reader.ReadAsync(cancellationToken)
            ? new AuthSession(reader.GetGuid(5), ReadUser(reader))
            : null;
        return (session, Stopwatch.GetElapsedTime(started).TotalMilliseconds);
    }

    internal async Task<NewSession?> LoginAsync(
        string loginName, string password, Guid? previousSessionId, CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.Value.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        var account = await LoadAccountAsync(connection, transaction, loginName.Trim().ToUpperInvariant(), null, cancellationToken);
        var now = clock.GetUtcNow();
        var verification = Hasher.VerifyHashedPassword(HashContext, account?.PasswordHash ?? DummyHash, password);

        if (account is null || !account.Active || account.LockoutUntil > now
            || (account.User.MustChangePassword && !(account.TemporaryExpiry > now)))
        {
            return null;
        }

        if (verification == PasswordVerificationResult.Failed)
        {
            var windowStart = account.WindowStart is { } previous && previous > now - LockWindow ? previous : now;
            var count = windowStart == now ? 1 : account.Failures + 1;
            const string failures = """
                UPDATE mini_social.users
                SET failed_login_window_started_at = @started, access_failed_count = @count,
                    lockout_until = CASE WHEN @count >= 5 THEN @until ELSE NULL END
                WHERE id = @id
                """;
            await using var failedAttempt = new NpgsqlCommand(failures, connection, transaction);
            failedAttempt.Parameters.AddWithValue("started", windowStart);
            failedAttempt.Parameters.AddWithValue("count", count);
            failedAttempt.Parameters.AddWithValue("until", now + LockWindow);
            failedAttempt.Parameters.AddWithValue("id", account.User.Id);
            await failedAttempt.ExecuteNonQueryAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return null;
        }

        const string reset = """
            UPDATE mini_social.users
            SET access_failed_count = 0, failed_login_window_started_at = NULL, lockout_until = NULL,
                password_hash = @hash
            WHERE id = @id
            """;
        await using (var resetFailures = new NpgsqlCommand(reset, connection, transaction))
        {
            resetFailures.Parameters.AddWithValue("id", account.User.Id);
            resetFailures.Parameters.AddWithValue("hash", verification == PasswordVerificationResult.SuccessRehashNeeded
                ? Hasher.HashPassword(HashContext, password) : account.PasswordHash);
            await resetFailures.ExecuteNonQueryAsync(cancellationToken);
        }

        if (previousSessionId is { } previousId)
        {
            await RevokeAsync(connection, transaction, previousId, cancellationToken);
        }
        var session = await IssueSessionAsync(connection, transaction, account.User, account.SecurityVersion, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return session;
    }

    internal async Task<(NewSession? Session, PasswordChangeFailure Failure)> ChangePasswordAsync(
        AuthSession session, string currentPassword, string newPassword, CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.Value.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        var account = await LoadAccountAsync(connection, transaction, null, session.User.Id, cancellationToken);
        if (account is null || !account.Active
            || (account.User.MustChangePassword && !(account.TemporaryExpiry > clock.GetUtcNow())))
        {
            return (null, PasswordChangeFailure.Expired);
        }

        const string check = """
            SELECT 1 FROM mini_social.user_sessions
            WHERE id = @session AND user_id = @user AND security_version = @version AND revoked_at IS NULL
              AND last_seen_at > statement_timestamp() - interval '30 minutes'
              AND absolute_expires_at > statement_timestamp()
            FOR UPDATE
            """;
        await using (var current = new NpgsqlCommand(check, connection, transaction))
        {
            current.Parameters.AddWithValue("session", session.Id);
            current.Parameters.AddWithValue("user", account.User.Id);
            current.Parameters.AddWithValue("version", account.SecurityVersion);
            if (await current.ExecuteScalarAsync(cancellationToken) is null)
            {
                return (null, PasswordChangeFailure.Expired);
            }
        }

        if (Hasher.VerifyHashedPassword(HashContext, account.PasswordHash, currentPassword) == PasswordVerificationResult.Failed)
        {
            return (null, PasswordChangeFailure.InvalidPassword);
        }

        const string change = """
            UPDATE mini_social.users
            SET password_hash = @hash, must_change_password = false, temp_password_expires_at = NULL,
                access_failed_count = 0, failed_login_window_started_at = NULL, lockout_until = NULL,
                security_version = security_version + 1, row_version = row_version + 1
            WHERE id = @id;

            UPDATE mini_social.user_sessions
            SET revoked_at = statement_timestamp()
            WHERE user_id = @id AND revoked_at IS NULL;
            """;
        await using (var update = new NpgsqlCommand(change, connection, transaction))
        {
            update.Parameters.AddWithValue("hash", Hasher.HashPassword(HashContext, newPassword));
            update.Parameters.AddWithValue("id", account.User.Id);
            await update.ExecuteNonQueryAsync(cancellationToken);
        }

        var replacement = await IssueSessionAsync(connection, transaction,
            account.User with { MustChangePassword = false }, account.SecurityVersion + 1, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return (replacement, PasswordChangeFailure.None);
    }

    internal async Task LogoutAsync(Guid sessionId, CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.Value.OpenConnectionAsync(cancellationToken);
        await RevokeAsync(connection, null, sessionId, cancellationToken);
    }

    private static async Task RevokeAsync(
        NpgsqlConnection connection, NpgsqlTransaction? transaction, Guid sessionId, CancellationToken cancellationToken)
    {
        const string sql = """
            UPDATE mini_social.user_sessions SET revoked_at = statement_timestamp()
            WHERE id = @id AND revoked_at IS NULL
            """;
        await using var command = new NpgsqlCommand(sql, connection, transaction);
        command.Parameters.AddWithValue("id", sessionId);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private static async Task<NewSession> IssueSessionAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, AuthUser user, long version, CancellationToken cancellationToken)
    {
        var bytes = RandomNumberGenerator.GetBytes(32);
        const string sql = """
            INSERT INTO mini_social.user_sessions
                (id, user_id, ticket_hash, issued_at, last_seen_at, absolute_expires_at, security_version)
            VALUES (@id, @user, @hash, statement_timestamp(), statement_timestamp(),
                    statement_timestamp() + interval '8 hours', @version)
            """;
        await using var command = new NpgsqlCommand(sql, connection, transaction);
        command.Parameters.AddWithValue("id", Guid.NewGuid());
        command.Parameters.AddWithValue("user", user.Id);
        command.Parameters.AddWithValue("hash", SHA256.HashData(bytes));
        command.Parameters.AddWithValue("version", version);
        await command.ExecuteNonQueryAsync(cancellationToken);
        return new NewSession(user, WebEncoders.Base64UrlEncode(bytes));
    }

    private static async Task<Account?> LoadAccountAsync(NpgsqlConnection connection,
        NpgsqlTransaction transaction, string? normalizedLogin, Guid? id, CancellationToken cancellationToken)
    {
        const string select = """
            SELECT u.id, u.login_name, u.display_name, r.name, u.must_change_password,
                   u.is_active, u.password_hash, u.security_version, u.temp_password_expires_at,
                   u.access_failed_count, u.failed_login_window_started_at, u.lockout_until
            FROM mini_social.users u JOIN mini_social.user_roles ur ON ur.user_id = u.id
                 JOIN mini_social.roles r ON r.id = ur.role_id
            """;
        var byId = id.HasValue;
        var where = byId ? " WHERE u.id = @key" : " WHERE u.normalized_login_name = @key";
        await using var command = new NpgsqlCommand(select + where + " FOR UPDATE OF u", connection, transaction);
        command.Parameters.AddWithValue("key", byId ? (object)id!.Value : normalizedLogin!);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken)
            ? new Account(ReadUser(reader), reader.GetBoolean(5), reader.GetString(6), reader.GetInt64(7),
                ReadTime(reader, 8), reader.GetInt32(9), ReadTime(reader, 10), ReadTime(reader, 11))
            : null;
    }

    private static AuthUser ReadUser(NpgsqlDataReader reader) =>
        new(reader.GetGuid(0), reader.GetString(1), reader.GetString(2), reader.GetString(3), reader.GetBoolean(4));

    private static DateTimeOffset? ReadTime(NpgsqlDataReader reader, int index) =>
        reader.IsDBNull(index) ? null : reader.GetFieldValue<DateTimeOffset>(index);

    private sealed record Account(AuthUser User, bool Active, string PasswordHash, long SecurityVersion,
        DateTimeOffset? TemporaryExpiry, int Failures, DateTimeOffset? WindowStart, DateTimeOffset? LockoutUntil);
}
