# One line per film browser, process id then tag: the tag is what win-end.ps1 takes.
Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
  ForEach-Object { if ($_.CommandLine -match 'strike-film-[a-f0-9-]{36}') { "$($_.ProcessId) $($Matches[0])" } }
