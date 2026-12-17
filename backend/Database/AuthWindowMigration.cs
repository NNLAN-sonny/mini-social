using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace MiniSocial.Api.Database;

[DbContext(typeof(MigrationContext))]
[Migration("20261217000200_LoginFailureWindow")]
public sealed class AuthWindowMigration : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTimeOffset>(
            name: "failed_login_window_started_at",
            table: "users",
            schema: "mini_social",
            type: "timestamp with time zone",
            nullable: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn("failed_login_window_started_at", "users", "mini_social");
    }
}
