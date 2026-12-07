// Run FIRST on your computer, with the real files in backend/models/ :
//   node scripts/tajweed/inspect-model.mjs [ai-models/model-int8.onnx] [ai-models/config.json]
// Prints what the ONNX file REALLY contains, so nothing is assumed from the model card.
import { readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadVocab } from '../../services/tajweed/ctc.js'
const [model = 'ai-models/model-int8.onnx', config = 'ai-models/config.json'] = process.argv.slice(2)
const ort = await import('onnxruntime-node')
const t0 = Date.now()
const s = await ort.InferenceSession.create(model, { executionProviders: ['cpu'] })
console.log(`model: ${model}  ${(statSync(model).size / 1e6).toFixed(1)} MB  loaded in ${Date.now() - t0} ms  (onnxruntime-node ${ort.env.versions.node})`)
console.log('inputs :', s.inputNames.join(', '), '| metadata:', JSON.stringify(s.inputMetadata ?? {}))
console.log('outputs:', s.outputNames.join(', '), '| metadata:', JSON.stringify(s.outputMetadata ?? {}))
const cfg = JSON.parse(readFileSync(config, 'utf8'))
console.log('config.json keys:', Object.keys(cfg).join(', '))
const show = (v) => JSON.stringify(v)?.slice(0, 160)
console.log('config.phonemes: type', Array.isArray(cfg.phonemes) ? 'array' : typeof cfg.phonemes, 'length', cfg.phonemes?.length ?? Object.keys(cfg.phonemes ?? {}).length, show(cfg.phonemes))
console.log('config.blank:', show(cfg.blank), '| riwayat:', show(cfg.riwayat), '| base:', show(cfg.base), '| epoch:', show(cfg.epoch), '| metrics:', show(cfg.metrics))
let vocab; try { ({ symbols: vocab } = loadVocab(cfg)); console.log('symbols (' + vocab.length + '):', vocab.join(' ')) } catch (e) { console.log('SYMBOLS: ' + e.message) }
const refs = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/tajweed/references.json', import.meta.url)), 'utf8'))
const refAlpha = new Set(Object.values(refs).flatMap((r) => [...r.p]))
if (vocab) {
  const v = new Set(vocab)
  console.log('reference symbols NOT in the model vocabulary:', [...refAlpha].filter((c) => !v.has(c)).join(' ') || 'none')
  console.log('model symbols never used by our references  :', vocab.filter((c) => !refAlpha.has(c)).join(' ') || 'none')
}
const heads = s.outputNames.filter((n) => n !== 'logprobs')
console.log(heads.length ? `EXTRA OUTPUTS PRESENT: ${heads.join(', ')}` : 'Only the phoneme head is present: NO separate sifat (articulation-attribute) outputs in this ONNX file.')
