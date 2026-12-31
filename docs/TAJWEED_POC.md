# Tajweed v2 in Node: proof of concept (phase 1)

**Status: the Node pipeline is built and unit-tested. The real model has NOT been run, and nothing has been compared with teachers yet.**
The build sandbox cannot download from Hugging Face or read the authors' source, and has no recordings or teacher marks.
Nothing in the app calls this code yet: the Python engine and every existing API, page and database model are unchanged.

## What was verified from the model card ([HisnLabs/tajweed-v2](https://huggingface.co/HisnLabs/tajweed-v2))
- Licence: Apache-2.0 for model, rule engine and code (card text; the repo's LICENSE file itself was not read). Base encoder Apache-2.0, labels MIT.
- ONNX `model-int8.onnx` (23 MB) / `model-fp32.onnx` (83 MB) contain **only the phoneme head**. The 10 sifat heads are in `model.safetensors` (PyTorch) only. So the ONNX path gives tajweed-aware phonemes (madd length, ghunnah, ikhfa', iqlab, qalqalah symbols) but **no separate articulation-attribute (sifat) outputs**.
- Inputs `mel` float32 [batch, 80, frames], `riwaya` int64 [batch] (0 Hafs); output `logprobs` [batch, frames, 43], index 0 = CTC blank. One verse, up to 30 s, 16 kHz mono, frames even and at most 3000.
- The model does not decide which verse was recited; the verse must be supplied. The rule engine (`imam.py`) is Python; its source could not be read here, so our comparison (`services/tajweed/compare.js`) is our own and judges **phoneme differences only**: it does not name tajweed rules.
- The card says: not for certifying reciters or grading exams; 3.6-8.9% of correct words still get a remark; 7.0% phoneme error on 159 learners (the authors' number, not ours).

## What was built and tested here
`services/tajweed/` features.js (Whisper log-mel), ctc.js, compare.js, session.js (onnxruntime-node); `data/tajweed/references.json` (6,236 verses, built offline with quran-transcript); tests in `test/tajweed.test.js` (6 passing):
- log-mel equals faster-whisper's own output (golden values, max difference < 0.001);
- CTC decoding; vocabulary loader refuses unknown `config.json` layouts loudly;
- the reference data is complete and ordered (41 distinct phoneme symbols);
- word-level judging on edited references (a skipped word, a swapped letter);
- ONNX tensors, dtypes and shapes through onnxruntime-node, using a tiny **plumbing fixture that recognises nothing**.
Measured in this sandbox (2 vCPU): log-mel 74 ms for 5 s of audio, 415 ms for 30 s (a simple DFT; can be made faster).

## Known limits and open questions
1. **Preprocessing details are unconfirmed**: whether the authors pad 160 samples and how they make the frame count even. Options `--tail-pad` and `--no-even` exist; compare Node with `py_reference.py` and with the authors' `inference.py`.
2. **Symbols**: the layout of `config.json` is unknown; `inspect-model.mjs` shows whether the model vocabulary covers our 41 reference symbols. If it does not, references must be rebuilt in the model's script.
3. **Word attribution** uses quran-transcript's character-to-phoneme mapping, which is approximate at word edges (a neighbour can be blamed for one phoneme). Verse-level phoneme error rate is the more reliable number.
4. **One verse (30 s) per call.** Multi-verse hifz / muraja'ah passages need splitting; not built.
5. **Single-letter checks** are untested with this model (trained on verses).
6. `onnxruntime-node` is an optional dependency. Its install script downloads extra files (it failed in the sandbox, which blocks nuget.org); `npm i --ignore-scripts` worked and the Linux x64 CPU library loads. Check your Render build.
7. Real-time (streaming) is not implemented; the model processes a whole verse.

## How to run the real evaluation (on your computer)
1. Download from the model page into `backend/ai-models/`: `onnx/model-int8.onnx` (and `model-fp32.onnx` if you want to compare) and `config.json`.
2. `cd backend && npm install` then `node scripts/tajweed/inspect-model.mjs ai-models/model-int8.onnx ai-models/config.json`. Send me the output.
3. Record verses (ideally 100+ from 10+ different people incl. women, children, non-Arabic speakers, phone microphones, some with deliberate mistakes). Put the audio and a `labels.json` in a folder:
```json
[{ "file": "ali-1-2.m4a", "surah": 1, "ayah": 2, "teacher": "incorrect", "wrongWords": [1], "omittedWords": [] },
 { "file": "ade-112-1.m4a", "surah": 112, "ayah": 1, "teacher": "correct" }]
```
   Have **two qualified teachers mark them independently** (word indexes from 0, as in the Uthmani text); use only marks they agree on, and report how often they disagreed.
4. `node scripts/tajweed/poc.mjs <folder> --threads 1` prints latency (p50/p95), real-time factor, CPU and peak memory, verse-level and word-level precision/recall and the false-accusation rate, and saves heard-vs-expected phonemes per file.
5. For equivalence with Python: `python scripts/tajweed/py_reference.py ai-models/model-int8.onnx ai-models/config.json file.wav` and compare with `heard` in `poc-results.json`.
Proposed release gate (my proposal, adjust with your teachers): false accusations on teacher-correct words very rare (for example under 2%) before this may gate progress; until then show results as advice only. Test on your actual Render instance size, not only your laptop.

## Phase 2 (wired in, experimental): the in-process checker
`backend/services/tajweed/engine.js` gives the app the same interface as the Python engine (`available`, `healthy`, `check`, `checkPassage`), so the letter "Check me AI" button, the Foundation read-aloud, Hifz and Muraja'ah checks appear without any separately hosted engine.
- **Selection:** if `LETTER_ENGINE_URL` is set, the Python engine is used exactly as before. If it is not set and the two files exist in `backend/ai-models/`, the in-process checker is used. `LOCAL_ENGINE=off` disables it. Env overrides: `TAJWEED_MODEL_PATH`, `TAJWEED_CONFIG_PATH`, `TAJWEED_THREADS`.
- **Audio:** 16 kHz WAV is read directly; webm/ogg/mp3/m4a go through ffmpeg (`ffmpeg-static` package, or `FFMPEG_PATH`, or a system ffmpeg). Audio is processed in memory and never stored.
- **Long passages** are cut at the quietest pause in each 14-28 s window and the heard scripts are joined.
- **Policy (copied from `engine/recite.py`):** a wrong, extra or missing letter or vowel makes a word *wrong*; a skipped word is *omitted*; trailing omitted words are *not reached*; differences in tajweed symbols (madd length, ghunnah, qalqalah, ikhfa') are *advice* and do not block. Silence or text that does not resemble the passage is reported as unreliable instead of accusing words.
- **Differences from the Python engine:** no articulation hints (the ONNX file has no sifat heads), so a letter check says only match / miss / none; word attribution is approximate at word edges; verses are judged as if the reader stops at each verse end (an extra short vowel right after a verse end is tolerated).
- **Tested:** unit tests with a stand-in for the model's output (judging, pause splitting, audio decoding, availability) and an end-to-end route test through the real ONNX runtime using the plumbing fixture. **Not tested:** how well the real model hears real learners, and our audio preprocessing against the authors' (see limits above). Treat all feedback as a practice aid until the teacher evaluation is done.

## Extra speech before or after the passage (31 Dec 2026)
A real screenshot showed many "Word 1: you added an extra sound at ..." messages: sounds said before the verse (a basmalah, a-'udhu) were all blamed on the first word. `judgePassage` now aligns with free ends: a run of 3 or more extra sounds before the first or after the last expected sound is returned as `extraSpeech` and not blamed on any word (shorter runs are still judged). Tests added (isolated run passed; the full `tajweed-engine.test.js` could not be run in the rebuilt sandbox because two unrelated files were missing). Not verified: that this was the cause on the user's recording.
