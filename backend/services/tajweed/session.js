// Tajweed v2 ONNX session (onnxruntime-node, CPU). Inputs: mel [1,80,frames] float32, riwaya [1] int64 (0 Hafs). Output: logprobs [1,frames/2?,43].
import { readFile } from 'node:fs/promises'
import { logMel } from './features.js'
import { ctcBestPath, loadVocab } from './ctc.js'

export async function loadTajweedModel({ modelPath, configPath, threads = 1, ort } = {}) {
  ort ??= await import('onnxruntime-node')
  const { symbols: vocab, blank } = loadVocab(JSON.parse(await readFile(configPath, 'utf8')))
  const session = await ort.InferenceSession.create(modelPath, { executionProviders: ['cpu'], intraOpNumThreads: threads, interOpNumThreads: 1, graphOptimizationLevel: 'all' })
  const io = { inputs: session.inputNames, outputs: session.outputNames }
  for (const need of ['mel', 'riwaya']) if (!io.inputs.includes(need)) throw new Error(`model inputs are ${io.inputs.join(', ')}; expected mel and riwaya`)
  if (!io.outputs.includes('logprobs')) throw new Error(`model outputs are ${io.outputs.join(', ')}; expected logprobs`)
  return {
    vocab, io, session,
    /** @param audio Float32Array 16 kHz mono. */
    async hear(audio, { riwaya = 0, features = {} } = {}) {
      if (audio.length > 16000 * 30) throw new Error('This model takes at most 30 seconds (one verse).')
      const { data, frames } = logMel(audio, features)
      const out = await session.run({ mel: new ort.Tensor('float32', data, [1, 80, frames]), riwaya: new ort.Tensor('int64', BigInt64Array.from([BigInt(riwaya)]), [1]) })
      const lp = out.logprobs
      const [, T, V] = lp.dims
      if (V !== vocab.length + 1) throw new Error(`model has ${V} outputs per frame but config.json lists ${vocab.length} symbols (+ blank)`)
      return { ...ctcBestPath(lp.data, T, vocab, { blank }), melFrames: frames, outFrames: T }
    },
  }
}
