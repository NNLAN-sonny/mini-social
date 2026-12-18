param(
  [string]$Dotnet = 'dotnet',
  [string]$PgBin = 'C:\Program Files\PostgreSQL\18\bin'
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$lab = Join-Path ([IO.Path]::GetTempPath()) ('search13-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $lab | Out-Null
Push-Location $repo
try {
  & $Dotnet build backend --no-restore -c Release
  if ($LASTEXITCODE) { throw 'Build failed' }
  $env:PGPASSWORD = [guid]::NewGuid().ToString('N')
  $env:PGPASSWORD | Set-Content "$lab/pw" -Encoding ascii
  & "$PgBin/initdb.exe" -D "$lab/pg" -U postgres --auth=scram-sha-256 --pwfile="$lab/pw" --locale=C -E UTF8 --no-sync | Out-Null
  if ($LASTEXITCODE) { throw 'initdb failed' }
  Remove-Item -LiteralPath "$lab/pw"
  & "$PgBin/pg_ctl.exe" -D "$lab/pg" -l "$lab/db.log" -o '-p 55494 -h 127.0.0.1' start
  if ($LASTEXITCODE) { throw 'PostgreSQL startup failed' }
  & "$PgBin/createdb.exe" -h 127.0.0.1 -p 55494 -U postgres search13
  if ($LASTEXITCODE) { throw 'Database creation failed' }
  $env:ConnectionStrings__Postgres = "Host=127.0.0.1;Port=55494;Database=search13;Username=postgres;Timeout=3;Password="+$env:PGPASSWORD
  $env:ASPNETCORE_ENVIRONMENT = 'Development'
  $env:Seed__Password = $env:PGPASSWORD
  $dll = (Resolve-Path 'backend/bin/Release/net10.0/MiniSocial.Api.dll').Path
  & $Dotnet $dll --contentRoot $lab --initialize-database
  if ($LASTEXITCODE) { throw 'Seed failed' }
  & "$PgBin/psql.exe" -X -h 127.0.0.1 -p 55494 -U postgres -d search13 -c 'UPDATE mini_social.users SET must_change_password=false,temp_password_expires_at=null'
  if ($LASTEXITCODE) { throw 'Seed accounts unavailable' }
  $env:TEST_API = 'http://127.0.0.1:5194'
  $env:TEST_ADMIN = 'admin-a@seed.example.invalid'
  $env:TEST_EDITOR = 'admin-b@seed.example.invalid'
  $env:TEST_PUBLISHER = 'admin-c@seed.example.invalid'
  $env:TEST_VIEWER = 'viewer@seed.example.invalid'
  $env:TEST_PREFIX = 'draft-check-'+[guid]::NewGuid().ToString('N')
  $env:TEST_PASSWORD = $env:PGPASSWORD
  $env:SEARCH_TEST_LAB = $lab
  $env:SEARCH_TEST_PG_BIN = $PgBin
  $server = Start-Process $Dotnet -ArgumentList @(('"'+$dll+'"'),'--urls',$env:TEST_API,'--contentRoot',('"'+$lab+'"')) -WindowStyle Hidden -PassThru -RedirectStandardOutput "$lab/api.log" -RedirectStandardError "$lab/api.err"
  for ($i=0; $i -lt 40; $i++) {
    if ($server.HasExited) { throw 'API startup failed' }
    try { Invoke-RestMethod "$env:TEST_API/health/live" -TimeoutSec 1 | Out-Null; break }
    catch { Start-Sleep -Milliseconds 250 }
  }
  node backend/tests/article-search.mjs
  if ($LASTEXITCODE) { throw 'Search integration assertions failed' }
} finally {
  if ($server -and !$server.HasExited) { $server.Kill(); $server.WaitForExit() }
  if (Test-Path -LiteralPath "$lab/pg/postmaster.pid") { & "$PgBin/pg_ctl.exe" -D "$lab/pg" -m fast stop }
  Pop-Location
  $resolved = (Resolve-Path -LiteralPath $lab).Path
  if ($resolved -eq [IO.Path]::GetFullPath($lab) -and (Split-Path $resolved -Leaf) -match '^search13-[a-f0-9]{32}$') {
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
}
