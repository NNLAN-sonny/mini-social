using System.Text.Json;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace MiniSocial.Api.Database;

[DbContext(typeof(MigrationContext))]
[Migration("20261217000300_ArticleReceiptResult")]
public sealed class ArticleReceiptMigration : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) =>
        migrationBuilder.AddColumn<JsonDocument>("result_payload", "operation_receipts",
            schema: "mini_social", type: "jsonb", nullable: true);

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.DropColumn("result_payload", "operation_receipts", "mini_social");
}
