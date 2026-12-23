Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
  Where-Object { $_.CommandLine -match 'strike-film-[a-f0-9-]{36}' } |
  Select-Object ProcessId, CommandLine
