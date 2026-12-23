"""Compare each Portuguese line with the final audio, including game voices."""
import difflib
import json
import os
import re
from pathlib import Path

os.environ["HF_HOME"] = str(Path("models").resolve())
from faster_whisper import WhisperModel

model = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", download_root="models")
segments, _ = model.transcribe("listen.wav", language="pt", word_timestamps=True,
                               condition_on_previous_text=False)
words = [(w.start, w.end, w.word) for s in segments for w in s.words or []]


def tokens(text):
    return re.findall(r"\w+", text.casefold())


failed = []
results = []
for line in json.loads(Path("expected.json").read_text(encoding="utf8")):
    heard = "".join(word for start, end, word in words
                    if line["time"] - .1 <= (start + end) / 2 <= line["end"] + .1)
    score = difflib.SequenceMatcher(None, tokens(line["text"]), tokens(heard)).ratio()
    results.append({**line, "heard": heard, "score": score})
    print(line["id"], round(score, 2), line["text"], "=>", heard)
    if score < .8:
        failed.append(line["id"])
Path("heard.json").write_text(json.dumps({"words": words, "lines": results}, ensure_ascii=False), encoding="utf8")
if failed:
    raise SystemExit("Review " + ", ".join(failed))
