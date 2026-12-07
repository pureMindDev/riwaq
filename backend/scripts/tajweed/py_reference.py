"""Cross-check: run the SAME ONNX model in Python (onnxruntime + faster-whisper features) and print its decoded text
for a wav file, so it can be compared with the Node output (`node scripts/tajweed/poc.mjs` saves `heard` per file).
Usage: pip install onnxruntime numpy faster-whisper ; python py_reference.py ai-models/model-int8.onnx ai-models/config.json file.wav
If the model authors' inference.py is available, compare with its `hear()` output too: that is the true reference."""
import sys, json, wave, numpy as np, onnxruntime as ort
from faster_whisper.feature_extractor import FeatureExtractor
model, config, wav = sys.argv[1:4]
cfg = json.load(open(config)); vocab = next(v for k in ("symbols","vocab","phoneme_symbols") for v in [cfg.get(k)] if isinstance(v, list))
vocab = vocab[-42:]
with wave.open(wav) as f: x = np.frombuffer(f.readframes(f.getnframes()), "<i2").astype("float32") / 32768
m = FeatureExtractor()(x); m = m[:, : m.shape[1] - (m.shape[1] % 2)]
s = ort.InferenceSession(model, providers=["CPUExecutionProvider"])
lp = s.run(None, {"mel": m[None].astype("float32"), "riwaya": np.array([0], "int64")})[0][0]
best = lp.argmax(-1); prev = 0; out = []
for b in best:
    if b != 0 and b != prev: out.append(vocab[b - 1])
    prev = b
print("".join(out))
