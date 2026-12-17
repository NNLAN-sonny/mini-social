using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace MiniSocial.Api.Database;

internal sealed class DatabaseBootstrap(string connectionString, string storageRoot, string? seedPassword)
{
    private static readonly SeedFile CurrentFile = new(
        "current", "seed/checklist-luu-don.txt", "Mẫu: kiểm tra khách hàng và tải lại danh sách đơn.");
    private static readonly SeedFile HistoryFile = new(
        "history", "seed/ghi-chu-quy-trinh-cu.txt", "Mẫu lưu trữ: ghi chú dùng cho quy trình cũ.");
    private const string SeedAdmin = "md5('mini-social:user:admin-a')::uuid";

    internal async Task InitializeAsync()
    {
        var options = new DbContextOptionsBuilder<MigrationContext>()
            .UseNpgsql(connectionString, postgres => postgres.MigrationsHistoryTable("__EFMigrationsHistory", "mini_social"))
            .Options;

        await using (var migration = new MigrationContext(options))
        {
            await migration.Database.MigrateAsync();
        }

        await using var connection = await OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await ApplySeedAsync(connection, transaction);
        await transaction.CommitAsync();
    }

    internal async Task VerifyAsync()
    {
        await using var connection = await OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await using (var checks = new NpgsqlCommand(DatabaseSql.Read("Verify"), connection, transaction))
        {
            await checks.ExecuteNonQueryAsync();
        }

        // Change a fixture password inside a transaction that will be rolled back.
        var changedHash = HashPassword();
        await using (var change = new NpgsqlCommand(
            $"UPDATE mini_social.users SET password_hash = @hash WHERE id = {SeedAdmin}", connection, transaction))
        {
            change.Parameters.AddWithValue("hash", changedHash);
            if (await change.ExecuteNonQueryAsync() != 1)
            {
                throw new InvalidOperationException("Missing fixture account for the seed replay check.");
            }
        }

        await ApplySeedAsync(connection, transaction);
        await using (var check = new NpgsqlCommand(
            $"SELECT password_hash FROM mini_social.users WHERE id = {SeedAdmin}", connection, transaction))
        {
            if (!string.Equals(await check.ExecuteScalarAsync() as string, changedHash, StringComparison.Ordinal))
            {
                throw new InvalidOperationException("Seed replay changed the fixture ID or password hash.");
            }
        }
        await transaction.RollbackAsync();

        var codes = await Task.WhenAll(AllocateTestCodeAsync(), AllocateTestCodeAsync());
        if (codes[0] == codes[1] || codes.Any(code => code <= 130))
        {
            throw new InvalidOperationException("Concurrent inserts did not receive distinct codes outside the seed range.");
        }
    }

    private async Task ApplySeedAsync(NpgsqlConnection connection, NpgsqlTransaction transaction)
    {
        await using (var seedLock = new NpgsqlCommand(
            "SELECT pg_advisory_xact_lock(hashtext('mini_social.seed'))", connection, transaction))
        {
            await seedLock.ExecuteNonQueryAsync();
        }

        await using var existing = new NpgsqlCommand(
            $"SELECT EXISTS (SELECT 1 FROM mini_social.users WHERE id = {SeedAdmin})", connection, transaction);
        if (await existing.ExecuteScalarAsync() is true)
        {
            return;
        }

        if (seedPassword is null || seedPassword.Length is < 12 or > 128)
        {
            throw new InvalidOperationException("Set Seed:Password to a local sample password of 12–128 characters before the first seed.");
        }

        await using var seed = new NpgsqlCommand(DatabaseSql.Read("Seed"), connection, transaction);
        foreach (var role in new[] { "admin_a", "admin_b", "admin_c", "viewer" })
        {
            seed.Parameters.AddWithValue($"{role}_hash", HashPassword(seedPassword));
        }

        foreach (var file in new[] { CurrentFile, HistoryFile })
        {
            var bytes = Encoding.UTF8.GetBytes(file.Content);
            await SaveSeedFileAsync(file.Key, bytes);
            seed.Parameters.AddWithValue($"{file.Name}_key", file.Key);
            seed.Parameters.AddWithValue($"{file.Name}_size", (long)bytes.Length);
            seed.Parameters.AddWithValue($"{file.Name}_hash", SHA256.HashData(bytes));
        }

        await seed.ExecuteNonQueryAsync();
    }

    private async Task<int> AllocateTestCodeAsync()
    {
        await using var connection = await OpenAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await using var insert = new NpgsqlCommand($"""
            INSERT INTO mini_social.articles (id, state, created_by_user_id)
            VALUES (gen_random_uuid(), 'draft', {SeedAdmin})
            RETURNING article_code
            """, connection, transaction);
        var code = (int)(await insert.ExecuteScalarAsync())!;
        await transaction.RollbackAsync();
        return code;
    }

    private async Task<NpgsqlConnection> OpenAsync()
    {
        var connection = new NpgsqlConnection(connectionString);
        try
        {
            await connection.OpenAsync();
            return connection;
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }
    }

    private async Task SaveSeedFileAsync(string key, byte[] bytes)
    {
        var path = Path.Combine(storageRoot, key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        if (File.Exists(path))
        {
            var existing = await File.ReadAllBytesAsync(path);
            if (!existing.AsSpan().SequenceEqual(bytes))
            {
                throw new InvalidOperationException("A seed attachment already exists with different contents.");
            }
            return;
        }

        var temporaryPath = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            await File.WriteAllBytesAsync(temporaryPath, bytes);
            File.Move(temporaryPath, path);
        }
        finally
        {
            File.Delete(temporaryPath);
        }
    }

    private static string HashPassword(string? password = null)
    {
        var hasher = new PasswordHasher<object>();
        return hasher.HashPassword(new object(), password ?? Convert.ToBase64String(RandomNumberGenerator.GetBytes(30)));
    }

    private sealed record SeedFile(string Name, string Key, string Content);
}
