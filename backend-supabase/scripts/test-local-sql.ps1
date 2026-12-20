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
$files += Get-ChildItem (Join-Path $backendRoot 'supabase/migrations/*.sql') | Sort-Object Name | ForEach-Object FullName
$files += @('api.sql','migration-flows.sql','file-access.sql') | ForEach-Object { Join-Path $backendRoot "supabase/tests/$_" }
$arguments = @('-h',$HostName,'-p',"$Port",'-U',$UserName,'-d',$databaseName,'-v','ON_ERROR_STOP=1','-q')
foreach ($file in $files) { $arguments += @('-f',$file) }
& (Join-Path $PostgresBin 'psql.exe') @arguments
if ($LASTEXITCODE -ne 0) { throw "SQL checks failed. Inspect disposable database $databaseName" }
Write-Output "PASS: all migrations and three SQL suites in disposable database $databaseName"
