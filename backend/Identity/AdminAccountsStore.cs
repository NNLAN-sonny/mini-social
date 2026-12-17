using System.Buffers.Binary;
using Npgsql;
using NpgsqlTypes;

namespace MiniSocial.Api.Identity;

internal sealed record AdminAccount(Guid Id, string LoginName, string DisplayName, string Role,
    bool MustChangePassword, bool IsActive, DateTimeOffset? TemporaryPasswordExpiresAt, DateTimeOffset? LockoutUntil,
    DateTimeOffset CreatedAt, string RowVersion);
internal sealed record AccountPage(IReadOnlyList<AdminAccount> Items, int Page, int PageSize, long Total);
internal enum AccountAction { Rename, Disable, Enable, ResetPassword }
internal enum AccountFailure { None, SessionExpired, Missing, Duplicate, Stale, LastAdmin }
internal sealed record AccountWrite(AdminAccount? Account, AccountFailure Failure = AccountFailure.None)
{
    internal static AccountWrite Failed(AccountFailure failure) => new(null, failure);
}

internal sealed partial class AuthStore
{
    private const string AccountFields = """
        u.id, u.login_name, u.display_name, r.name AS role, u.must_change_password, u.is_active,
        u.temp_password_expires_at, u.lockout_until, u.created_at, u.row_version
        """;
    private const string AccountTables = """
        FROM mini_social.users u
        JOIN mini_social.user_roles ur ON ur.user_id = u.id
        JOIN mini_social.roles r ON r.id = ur.role_id
        """;

    internal async Task<AccountPage> ListAccountsAsync(string query, string? state, int page, int pageSize, CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.Value.OpenConnectionAsync(cancellationToken);
        var sql = $"""
            WITH matched AS MATERIALIZED (
                SELECT {AccountFields}
                {AccountTables}
                WHERE (strpos(lower(u.login_name), lower(@query)) > 0 OR strpos(lower(u.display_name), lower(@query)) > 0)
                  AND CASE @state
                      WHEN 'disabled' THEN NOT u.is_active
                      WHEN 'temporarily_locked' THEN u.is_active AND coalesce(u.lockout_until > statement_timestamp(), FALSE)
                      WHEN 'active' THEN u.is_active AND NOT coalesce(u.lockout_until > statement_timestamp(), FALSE)
                      ELSE TRUE
                  END
            ), result_page AS (
                SELECT * FROM matched ORDER BY lower(login_name), id LIMIT @size OFFSET @offset
            )
            SELECT p.*, counts.total
            FROM (SELECT count(*) AS total FROM matched) counts
            LEFT JOIN result_page p ON TRUE
            ORDER BY lower(p.login_name), p.id
            """;
        await using var command = new NpgsqlCommand(sql, connection);
        command.Parameters.AddWithValue("query", query);
        command.Parameters.AddWithValue("state", NpgsqlDbType.Text, (object?)state ?? DBNull.Value);
        command.Parameters.AddWithValue("size", pageSize);
        command.Parameters.AddWithValue("offset", ((long)page - 1) * pageSize);
        await using var result = await command.ExecuteReaderAsync(cancellationToken);
        var items = new List<AdminAccount>(pageSize);
        long total = 0;
        while (await result.ReadAsync(cancellationToken))
        {
            total = result.GetInt64(10);
            if (!result.IsDBNull(0)) items.Add(ReadAdminAccount(result));
        }
        return new AccountPage(items, page, pageSize, total);
    }

    internal async Task<AccountWrite> CreateAccountAsync(AuthSession actor, string loginName, string displayName,
        string role, string password, CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.Value.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        if (!await LockAccountChangesAsync(connection, transaction, actor, cancellationToken))
        {
            return AccountWrite.Failed(AccountFailure.SessionExpired);
        }

        var id = Guid.NewGuid();
        const string insert = """
            INSERT INTO mini_social.users
                (id, login_name, normalized_login_name, display_name, password_hash, must_change_password,
                 temp_password_expires_at, created_by_user_id)
            VALUES (@id, @login, @normalized, @display, @hash, TRUE, statement_timestamp() + interval '24 hours', @actor)
            ON CONFLICT (normalized_login_name) DO NOTHING
            RETURNING id
            """;
        await using (var command = new NpgsqlCommand(insert, connection, transaction))
        {
            command.Parameters.AddWithValue("id", id);
            command.Parameters.AddWithValue("login", loginName);
            command.Parameters.AddWithValue("normalized", loginName.ToUpperInvariant());
            command.Parameters.AddWithValue("display", displayName);
            command.Parameters.AddWithValue("hash", Hasher.HashPassword(HashContext, password));
            command.Parameters.AddWithValue("actor", actor.User.Id);
            if (await command.ExecuteScalarAsync(cancellationToken) is null)
            {
                return AccountWrite.Failed(AccountFailure.Duplicate);
            }
        }

        const string assign = """
            INSERT INTO mini_social.user_roles (user_id, role_id)
            SELECT @id, id FROM mini_social.roles WHERE name = @role
            """;
        await using (var command = new NpgsqlCommand(assign, connection, transaction))
        {
            command.Parameters.AddWithValue("id", id);
            command.Parameters.AddWithValue("role", role);
            if (await command.ExecuteNonQueryAsync(cancellationToken) != 1)
            {
                throw new InvalidOperationException("The account role was not configured.");
            }
        }

        var account = await ReadAdminAccountAsync(connection, transaction, id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new AccountWrite(account);
    }

    internal async Task<AccountWrite> UpdateAccountAsync(AuthSession actor, Guid id, string rowVersion,
        AccountAction action, string? value, CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.Value.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        if (!await LockAccountChangesAsync(connection, transaction, actor, cancellationToken))
        {
            return AccountWrite.Failed(AccountFailure.SessionExpired);
        }
        var target = await ReadAdminAccountAsync(connection, transaction, id, cancellationToken);
        if (target is null) return AccountWrite.Failed(AccountFailure.Missing);
        if (target.RowVersion != rowVersion) return AccountWrite.Failed(AccountFailure.Stale);

        if (action == AccountAction.Disable && target.IsActive && target.Role == "Admin")
        {
            const string otherAdmin = """
                SELECT EXISTS (
                    SELECT 1 FROM mini_social.users u
                    JOIN mini_social.user_roles ur ON ur.user_id = u.id
                    JOIN mini_social.roles r ON r.id = ur.role_id
                    WHERE u.is_active AND r.name = 'Admin' AND u.id <> @id
                )
                """;
            await using var check = new NpgsqlCommand(otherAdmin, connection, transaction);
            check.Parameters.AddWithValue("id", id);
            if (await check.ExecuteScalarAsync(cancellationToken) is false)
            {
                return AccountWrite.Failed(AccountFailure.LastAdmin);
            }
        }

        if ((action == AccountAction.Disable && !target.IsActive) || (action == AccountAction.Enable && target.IsActive))
        {
            return new AccountWrite(target);
        }

        var update = action switch
        {
            AccountAction.Rename => "display_name = @name",
            AccountAction.Disable => "is_active = FALSE, security_version = security_version + 1",
            AccountAction.Enable => "is_active = TRUE",
            AccountAction.ResetPassword => """
                password_hash = @hash, must_change_password = TRUE,
                temp_password_expires_at = statement_timestamp() + interval '24 hours',
                access_failed_count = 0, failed_login_window_started_at = NULL, lockout_until = NULL,
                security_version = security_version + 1
                """,
            _ => throw new ArgumentOutOfRangeException(nameof(action))
        };

        await using (var command = new NpgsqlCommand(
            "UPDATE mini_social.users SET " + update + ", row_version = row_version + 1 WHERE id = @id", connection, transaction))
        {
            command.Parameters.AddWithValue("id", id);
            if (action == AccountAction.Rename)
            {
                command.Parameters.AddWithValue("name", value!);
            }
            if (action == AccountAction.ResetPassword)
            {
                command.Parameters.AddWithValue("hash", Hasher.HashPassword(HashContext, value!));
            }
            await command.ExecuteNonQueryAsync(cancellationToken);
        }

        if (action is AccountAction.Disable or AccountAction.ResetPassword)
        {
            const string revoke = """
                UPDATE mini_social.user_sessions SET revoked_at = statement_timestamp()
                WHERE user_id = @id AND revoked_at IS NULL
                """;
            await using var command = new NpgsqlCommand(revoke, connection, transaction);
            command.Parameters.AddWithValue("id", id);
            await command.ExecuteNonQueryAsync(cancellationToken);
        }

        var account = await ReadAdminAccountAsync(connection, transaction, id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new AccountWrite(account);
    }

    private static async Task<bool> LockAccountChangesAsync(NpgsqlConnection connection,
        NpgsqlTransaction transaction, AuthSession actor, CancellationToken cancellationToken)
    {
        // Admin changes are infrequent. Serialize them before rechecking the actor or counting active admins.
        await using (var gate = new NpgsqlCommand(
            "SELECT pg_advisory_xact_lock(hashtextextended('mini_social.admin_users', 0))", connection, transaction))
        {
            await gate.ExecuteNonQueryAsync(cancellationToken);
        }

        var sql = $"""
            SELECT 1 {AccountTables}
            JOIN mini_social.user_sessions s ON s.user_id = u.id
            WHERE u.id = @actor AND s.id = @session AND u.is_active AND NOT u.must_change_password
              AND r.name = 'Admin' AND s.security_version = u.security_version AND s.revoked_at IS NULL
              AND s.last_seen_at > statement_timestamp() - interval '30 minutes'
              AND s.absolute_expires_at > statement_timestamp()
            FOR UPDATE OF u, s
            """;
        await using var authorize = new NpgsqlCommand(sql, connection, transaction);
        authorize.Parameters.AddWithValue("actor", actor.User.Id);
        authorize.Parameters.AddWithValue("session", actor.Id);
        return await authorize.ExecuteScalarAsync(cancellationToken) is not null;
    }

    private static async Task<AdminAccount?> ReadAdminAccountAsync(NpgsqlConnection connection,
        NpgsqlTransaction transaction, Guid id, CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand(
            $"SELECT {AccountFields} {AccountTables} WHERE u.id = @id FOR UPDATE OF u", connection, transaction);
        command.Parameters.AddWithValue("id", id);
        await using var result = await command.ExecuteReaderAsync(cancellationToken);
        return await result.ReadAsync(cancellationToken) ? ReadAdminAccount(result) : null;
    }

    private static AdminAccount ReadAdminAccount(NpgsqlDataReader row)
    {
        Span<byte> bytes = stackalloc byte[sizeof(long)];
        BinaryPrimitives.WriteInt64BigEndian(bytes, row.GetInt64(9));
        return new AdminAccount(row.GetGuid(0), row.GetString(1), row.GetString(2), row.GetString(3),
            row.GetBoolean(4), row.GetBoolean(5), ReadTime(row, 6), ReadTime(row, 7),
            row.GetFieldValue<DateTimeOffset>(8), Convert.ToBase64String(bytes));
    }
}
