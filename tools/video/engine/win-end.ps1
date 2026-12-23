param($tag)
if ($tag -notmatch '^strike-film-[a-f0-9-]{36}$') { exit 1 }
Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
  Where-Object { $_.CommandLine -like "*$tag*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 400
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path $env:TEMP $tag)
