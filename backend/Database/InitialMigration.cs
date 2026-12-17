using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace MiniSocial.Api.Database;

internal sealed class MigrationContext(DbContextOptions<MigrationContext> options) : DbContext(options);

[DbContext(typeof(MigrationContext))]
[Migration("20261217000100_InitialMiniSocial")]
public sealed class InitialMigration : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.EnsureSchema("mini_social");
        migrationBuilder.Sql(DatabaseSql.Read("Initial"));
    }

    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("The initial migration cannot be rolled back automatically.");
}

internal static class DatabaseSql
{
    internal static string Read(string name)
    {
        using var stream = typeof(DatabaseSql).Assembly.GetManifestResourceStream($"MiniSocial.Api.Database.{name}.sql")
            ?? throw new InvalidOperationException($"Missing database script {name}.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
