"""Build-time only: the sound each of the 28 letters should make (letter + fatha, as engine/letters.py does).
Writes backend/data/tajweed/letters.json: { "<letter>": "<expected first phoneme>" }. Needs: pip install quran-transcript"""
import json, os
from quran_transcript import MoshafAttributes, quran_phonetizer
M = MoshafAttributes(rewaya="hafs", madd_monfasel_len=4, madd_mottasel_len=4, madd_mottasel_waqf=4, madd_aared_len=4)
CH = "ابتثجحخدذرزسشصضطظعغفقكلمنهوي"
out = {}
for c in CH:
    t = "أَ" if c == "ا" else c + "َ"
    out[c] = quran_phonetizer(t, M, remove_spaces=True).phonemes[0]
json.dump(out, open(os.path.join(os.path.dirname(__file__), "..", "..", "data", "tajweed", "letters.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print(len(out), "".join(out.values()))
