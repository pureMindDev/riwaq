"""Test fixtures for the Node pipeline (run once; outputs are committed).
 1. golden.json: log-mel values made by faster-whisper's own FeatureExtractor for deterministic synthetic audio.
 2. plumbing.onnx: a tiny ONNX with the model card's input/output signature (mel[1,80,F], riwaya[1] int64 -> logprobs[1,F/2,43]).
    It RECOGNISES NOTHING. It exists only to test tensor shapes, dtypes and decoding in onnxruntime-node."""
import json, os, numpy as np, onnx
from onnx import helper, TensorProto as T
from faster_whisper.feature_extractor import FeatureExtractor
here = os.path.join(os.path.dirname(__file__), "..", "..", "test", "fixtures", "tajweed")
rng = np.random.default_rng(7)
def audio(sec):
    t = np.arange(int(16000 * sec)) / 16000
    return (0.3*np.sin(2*np.pi*220*t) + 0.2*np.sin(2*np.pi*1370*t*(1+0.1*t)) + 0.02*rng.standard_normal(t.size)).astype("float32")
gold = {}
for name, sec in [("a", 1.0), ("b", 2.37)]:
    x = audio(sec); m = FeatureExtractor()(x)          # [80, frames]   (default padding=160)
    f = m.shape[1] - (m.shape[1] % 2)
    gold[name] = {"audio": [float(v) for v in x], "frames": int(m.shape[1]), "mel_even": [[float(v) for v in row[:f]] for row in m[::13]], "rows": list(range(0, 80, 13))}
json.dump(gold, open(os.path.join(here, "golden.json"), "w"))
W = (rng.standard_normal((80, 43)) * 0.3).astype("float32")
nodes = [
  helper.make_node("Transpose", ["mel"], ["mt"], perm=[0, 2, 1]),
  helper.make_node("MatMul", ["mt", "W"], ["logits"]),
  helper.make_node("Slice", ["logits", "s0", "e0", "ax", "st"], ["half"]),
  helper.make_node("LogSoftmax", ["half"], ["logprobs"], axis=2),
]
inits = [onnx.numpy_helper.from_array(W, "W"), onnx.numpy_helper.from_array(np.array([0], "int64"), "s0"), onnx.numpy_helper.from_array(np.array([2**31-1], "int64"), "e0"), onnx.numpy_helper.from_array(np.array([1], "int64"), "ax"), onnx.numpy_helper.from_array(np.array([2], "int64"), "st")]
g = helper.make_graph(nodes, "plumbing",
  [helper.make_tensor_value_info("mel", T.FLOAT, [1, 80, "F"]), helper.make_tensor_value_info("riwaya", T.INT64, [1])],
  [helper.make_tensor_value_info("logprobs", T.FLOAT, [1, "H", 43])], inits)
m = helper.make_model(g, opset_imports=[helper.make_opsetid("", 17)]); m.ir_version = 9
onnx.checker.check_model(m); onnx.save(m, os.path.join(here, "plumbing.onnx"))
json.dump({"symbols": [chr(0x0621 + i) for i in range(42)]}, open(os.path.join(here, "plumbing-config.json"), "w"), ensure_ascii=False)
print("ok")
