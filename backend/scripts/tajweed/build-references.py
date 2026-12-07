"""Build-time only (never runs in production): reference phonetic scripts for every verse, from quran-transcript (MIT).

Writes backend/data/tajweed/references.json:  { "S:A": { "p": "<phonemes>", "w": [phoneme start of each word], "t": "<uthmani>" } }
Settings match engine/recite.py (Hafs, all madd lengths 4, as if the reader stops at the end of the verse).
Usage: pip install quran-transcript ; python scripts/tajweed/build-references.py
"""
import json, os, sys
from quran_transcript import Aya, MoshafAttributes, quran_phonetizer

M = MoshafAttributes(rewaya="hafs", madd_monfasel_len=4, madd_mottasel_len=4, madd_mottasel_waqf=4, madd_aared_len=4)
COUNTS = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6]
assert sum(COUNTS) == 6236 and len(COUNTS) == 114
out = {}
for s, n in enumerate(COUNTS, 1):
    for a in range(1, n + 1):
        text = Aya(s, a).get().uthmani
        r = quran_phonetizer(text, M, remove_spaces=True, sura_idx=s)
        assert len(r.mappings) == len(text), (s, a)
        starts, pos = [], 0
        for w in text.split(" "):
            idx = [m for m in r.mappings[pos:pos + len(w)] if not m.deleted]
            starts.append(min((m.start for m in idx), default=None))
            pos += len(w) + 1
        # a word with no sound of its own (all deleted) starts where the next sound starts
        nxt = len(r.phonemes)
        for i in range(len(starts) - 1, -1, -1):
            if starts[i] is None: starts[i] = nxt
            nxt = starts[i]
        # the library's char->phoneme mapping is approximate at word edges: keep starts ordered and inside the script
        for i in range(len(starts)):
            starts[i] = min(len(r.phonemes), max(starts[i], starts[i - 1] if i else 0))
        out[f"{s}:{a}"] = {"p": r.phonemes, "w": starts, "t": text}
dest = os.path.join(os.path.dirname(__file__), "..", "..", "data", "tajweed", "references.json")
with open(dest, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
alpha = sorted({c for v in out.values() for c in v["p"]})
print(len(out), "verses;", len(alpha), "distinct phoneme symbols:", "".join(alpha))
