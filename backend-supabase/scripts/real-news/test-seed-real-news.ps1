param(
  [string]$PostgresBin = 'C:\Program Files\PostgreSQL\18\bin',
  [int]$Port = 55439,
  [string]$UserName = 'postgres',
  [string]$BackendRoot = (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent)
)
$ErrorActionPreference = 'Stop'
# New loopback database only. Does not read hosted credentials or environment files.
$databaseName = 'mini_social_real_news_' + [Guid]::NewGuid().ToString('N')
& (Join-Path $PostgresBin 'createdb.exe') -h 127.0.0.1 -p $Port -U $UserName $databaseName
if ($LASTEXITCODE -ne 0) { throw 'Cannot create disposable database' }
$files = @((Join-Path $BackendRoot 'supabase/tests/local-platform.sql'))
$files += Get-ChildItem (Join-Path $BackendRoot 'supabase/migrations/*.sql') | Sort-Object Name | ForEach-Object FullName
$psqlArgs = @('-h','127.0.0.1','-p',"$Port",'-U',$UserName,'-d',$databaseName,'-v','ON_ERROR_STOP=1','-q')
foreach ($file in $files) { $psqlArgs += @('-f',$file) }
& (Join-Path $PostgresBin 'psql.exe') @psqlArgs
if ($LASTEXITCODE -ne 0) { throw "Migration checks failed: $databaseName" }
# This must fail atomically before an importing Admin exists.
& (Join-Path $PostgresBin 'psql.exe') -h 127.0.0.1 -p $Port -U $UserName -d $databaseName -v ON_ERROR_STOP=1 -q -f (Join-Path $PSScriptRoot 'seed-real-news.sql')
if ($LASTEXITCODE -eq 0) { throw 'Expected seed to reject a database without an Admin' }
$count = & (Join-Path $PostgresBin 'psql.exe') -h 127.0.0.1 -p $Port -U $UserName -d $databaseName -Atc 'SELECT count(*) FROM mini_social.articles'
if ($LASTEXITCODE -ne 0 -or $count -ne '0') { throw 'Failed import was not atomic' }
& python -B -X utf8 (Join-Path $PSScriptRoot 'test_vacom_seed.py') --psql (Join-Path $PostgresBin 'psql.exe') --port $Port --user $UserName --database $databaseName
if ($LASTEXITCODE -ne 0) { throw 'VACOM upgrade checks failed' }
$newsStats = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'corpus_stats.json') | ConvertFrom-Json
& (Join-Path $PostgresBin 'psql.exe') -h 127.0.0.1 -p $Port -U $UserName -d $databaseName -v ON_ERROR_STOP=1 -v "expected_count=$($newsStats.total)" -v "expected_infra=$($newsStats.groups.infra)" -v "expected_tags=$($newsStats.tagLinks)" -v "expected_issue=$($newsStats.articleTypes.issue)" -q -f (Join-Path $PSScriptRoot 'test-seed-real-news.sql')
if ($LASTEXITCODE -ne 0) { throw "Seed checks failed: $databaseName" }
Write-Output "PASS: isolated integration checks in $databaseName (database retained for inspection)"
