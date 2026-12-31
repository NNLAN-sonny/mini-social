param(
  [string]$PostgresBin = 'C:\Program Files\PostgreSQL\18\bin',
  [string]$HostName = '127.0.0.1',
  [int]$Port = 55439,
  [string]$UserName = 'postgres'
)
$ErrorActionPreference = 'Stop'
# Creates a new disposable database only; never points at the linked Supabase project.
$databaseName = 'mini_social_check_' + [Guid]::NewGuid().ToString('N')
$backendRoot = Split-Path $PSScriptRoot -Parent
& (Join-Path $PostgresBin 'createdb.exe') -h $HostName -p $Port -U $UserName $databaseName
if ($LASTEXITCODE -ne 0) { throw 'Cannot create isolated test database' }
$files = @((Join-Path $backendRoot 'supabase/tests/local-platform.sql'))
# Historical suites verify the pre-classification publication contract before the new required field.
$legacySuites = @('api.sql','migration-flows.sql','file-access.sql','freeform-api.sql','lazy-freeform-drafts.sql','freeform-search-access.sql','unified-editor.sql') | ForEach-Object { Join-Path $backendRoot "supabase/tests/$_" }
$migrations = Get-ChildItem (Join-Path $backendRoot 'supabase/migrations/*.sql') | Sort-Object Name
foreach ($migration in $migrations) {
  if ($migration.Name -eq '20261226000500_article_types.sql') { $files += $legacySuites }
  if ($migration.Name -eq '20261225000100_freeform_revision_schema.sql') {
    $files += Join-Path $backendRoot 'supabase/tests/freeform-before-migration.sql'
    $files += $migration.FullName
    $files += Join-Path $backendRoot 'supabase/tests/freeform-schema.sql'
  } else {
    $files += $migration.FullName
  }
}
$files += @('article-types.sql','article-type-catalog.sql','questions.sql','profile.sql') | ForEach-Object { Join-Path $backendRoot "supabase/tests/$_" }
$arguments = @('-h',$HostName,'-p',"$Port",'-U',$UserName,'-d',$databaseName,'-v','ON_ERROR_STOP=1','-q')
foreach ($file in $files) { $arguments += @('-f',$file) }
& (Join-Path $PostgresBin 'psql.exe') @arguments
if ($LASTEXITCODE -ne 0) { throw "SQL checks failed. Inspect disposable database $databaseName" }
Write-Output "PASS: all migrations, freeform schema checks and article classification / question / Profile API checks in disposable database $databaseName"
