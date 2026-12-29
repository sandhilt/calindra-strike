# Closing music

Run `node music.mjs` here. It synthesizes the closing and reads `music.v12a.wav` to retain the mastered exterior, including the end hook. Both 10 ms blends are inside the edit. The reference peaks at 26,540 PCM units, beyond the original generator's 22,200 ceiling.

| Seconds | Key | Chords, one per 4/4 bar | BPM | Strongest pitch classes (%) | Entry step / ±1 ms max |
|---|---|---|---:|---|---:|
| 934.4–946.2 | D minor | Dm Bb Gm A Dm Dm | 122.03 | A 25, F 21, D 20 | 8 / 10 |
| 946.2–957.0 | F major | F C Bb Gm C F | 133.33 | C 29, Bb 16, G 14 | 0 / 42 |
| 957.0–964.7 | G minor | Gm Eb Cm D | 124.68 | G 25, Eb 19, D 16 | 4 / 21 |
| 964.7–976.0 | C minor | Cm Eb Fm G Cm G | 127.43 | G 24, C 16, Eb 13 | 7 / 58 |
| 976.0–986.9 | A minor | Am F G E Am Am | 132.11 | E 23, A 21, G 19 | 7 / 56 |
| 986.9–994.9 | D minor | Dm Bb Gm A | 120.00 | A 35, C# 17, D 13 | 45 / 48 |

The exit at 994.9 s measured 0 / 57. Steps are maximum absolute adjacent-sample differences across channels in signed 16-bit units. Outside [934.4, 994.9), the largest difference from v12a was **0**.

The score gives the keys, chords and bar grid. The saved WAV has **32/32 distinct stereo PCM bars** by direct comparison and the score has **31/32 distinct chord and lead sequences**. Pitch shares use left-channel energy at MIDI 43–81 in 250 ms Hann windows.

| Saved WAV measurement | v12a | New |
|---|---:|---:|
| Integrated, 60.5 s (EBU R128) | −17.1 LUFS | −17.2 LUFS |
| True peak, 60.5 s | −4.3 dBTP | −3.6 dBTP |
| Music at 1–4 kHz during x22, 987.2–992.951 s | −36.72 dBFS RMS | −46.62 dBFS RMS |

FFmpeg high-pass and low-pass filters followed by stereo astats show 9.90 dB less music in the speech band. This measures the bed alone. The narration mix was not auditioned.
