param($sourceFile,$out)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]|Out-Null
[Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime]|Out-Null
$as=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
function Await($op,$t){$k=$as.MakeGenericMethod($t).Invoke($null,@($op));$k.Wait()|Out-Null;$k.Result}
$s=New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
foreach($r in (Get-Content -Raw -Encoding UTF8 $sourceFile|ConvertFrom-Json)){
 $v=$r[2]; $s.Voice=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices|?{$_.DisplayName -like ('*'+$v+'*')}|select -First 1; $s.Options.SpeakingRate=[double]$r[3]; $s.Options.AudioPitch=[double]$r[4]
 $st=Await ($s.SynthesizeTextToStreamAsync($r[1])) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
 $rd=New-Object Windows.Storage.Streams.DataReader($st.GetInputStreamAt(0)); Await ($rd.LoadAsync([uint32]$st.Size)) ([uint32])|Out-Null
 $b=New-Object byte[] $st.Size; $rd.ReadBytes($b); [IO.File]::WriteAllBytes((Join-Path $out ($r[0]+'.wav')),$b) }
$s.Voice.DisplayName