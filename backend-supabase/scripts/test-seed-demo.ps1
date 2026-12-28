param(
  [string]$PostgresBin = 'C:\Program Files\PostgreSQL\18\bin',
  [int]$Port = 55439,
  [string]$UserName = 'postgres'
)
$ErrorActionPreference = 'Stop'
# Loopback only, always a NEW database. No Supabase/cloud credentials are read.
$databaseName = 'mini_social_seed_check_' + [Guid]::NewGuid().ToString('N')
$backendRoot = Split-Path $PSScriptRoot -Parent
& (Join-Path $PostgresBin 'createdb.exe') -h 127.0.0.1 -p $Port -U $UserName $databaseName
if ($LASTEXITCODE -ne 0) { throw 'Cannot create isolated test database' }
$files = @((Join-Path $backendRoot 'supabase/tests/local-platform.sql'))
$files += Get-ChildItem (Join-Path $backendRoot 'supabase/migrations/*.sql') | Sort-Object Name | ForEach-Object FullName
$files += Join-Path $backendRoot 'supabase/tests/seed-demo.sql'
$files += Join-Path $backendRoot 'supabase/tests/incident-article-filter.sql'
$files += Join-Path $backendRoot 'supabase/tests/list-cover-urls.sql'
$files += Join-Path $backendRoot 'supabase/tests/direct-rpc-access.sql'
$arguments = @('-h','127.0.0.1','-p',"$Port",'-U',$UserName,'-d',$databaseName,'-v','ON_ERROR_STOP=1','-q')
foreach ($file in $files) { $arguments += @('-f',$file) }
& (Join-Path $PostgresBin 'psql.exe') @arguments
if ($LASTEXITCODE -ne 0) { throw "Seed checks failed. Inspect disposable database $databaseName" }
Write-Output "PASS: seed checks in disposable database $databaseName"
