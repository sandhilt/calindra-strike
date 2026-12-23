param($chrome, $tag)
$ErrorActionPreference = 'Stop'
if ($tag -notmatch '^strike-film-[a-f0-9-]{36}$') { exit 1 }
$profileDir = Join-Path $env:TEMP $tag
$argsList = @('--headless=new', '--force_high_performance_gpu', '--ignore-gpu-blocklist',
  '--no-first-run', '--mute-audio', '--disable-extensions', '--remote-debugging-port=0',
  ('--user-data-dir="' + $profileDir + '"'), 'about:blank')
Start-Process -FilePath $chrome -ArgumentList $argsList -WorkingDirectory $env:TEMP
$file = Join-Path $profileDir 'DevToolsActivePort'
for ($i=0; $i -lt 150; $i++) {
  Start-Sleep -Milliseconds 100
  if (Test-Path $file) {
    $port = Get-Content $file -TotalCount 1
    if ($port) { Write-Output $port; exit 0 }
  }
}
throw 'Chrome startup timed out'
