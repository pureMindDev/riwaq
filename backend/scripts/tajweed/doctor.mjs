// Run from the backend folder:  node scripts/tajweed/doctor.mjs
// Tells you why the in-process AI checker is (not) available. Does not start the server.
import { existsSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { loadConfig } from '../../config/index.js'
import { ffmpegPath } from '../../services/tajweed/audio.js'
import { createLocalEngine } from '../../services/tajweed/engine.js'

const ok = (m) => console.log('  OK   ' + m), bad = (m) => console.log('  FAIL ' + m)
const cfg = loadConfig(process.env)
console.log('Node', process.version, process.platform, process.arch)
console.log('\n1. Settings')
console.log(`  LETTER_ENGINE_URL = ${process.env.LETTER_ENGINE_URL ? process.env.LETTER_ENGINE_URL + '   <-- the Python engine address is set, so the app uses THAT, not the Node engine' : '(not set)'}`)
console.log(`  LOCAL_ENGINE      = ${process.env.LOCAL_ENGINE || '(not set, on)'}`)
console.log('\n2. Model files')
for (const f of [cfg.localEngine.modelPath, cfg.localEngine.configPath]) existsSync(f) ? ok(`${f}  (${(statSync(f).size / 1e6).toFixed(1)} MB)`) : bad(`missing: ${f}   (put model-int8.onnx and config.json in backend/ai-models/)`)
console.log('\n3. ONNX runtime')
try { const ort = await import('onnxruntime-node'); ok(`onnxruntime-node ${ort.env.versions.node}`) } catch (e) { bad(`cannot load onnxruntime-node: ${e.message.split('\n')[0]}   (try: npm install, or npm install --ignore-scripts)`) }
console.log('\n4. ffmpeg (needed for phone/browser recordings)')
const ff = ffmpegPath()
const v = spawnSync(ff, ['-version'], { encoding: 'utf8' })
v.status === 0 ? ok(`${ff}: ${v.stdout.split('\n')[0]}`) : bad(`ffmpeg not usable (${ff}). Install it with:  winget install ffmpeg  (then close and reopen Git Bash), or set FFMPEG_PATH`)
console.log('\n5. The checker')
const e = createLocalEngine({ config: cfg })
console.log(`  available: ${e.available}`)
if (e.available) { const t = Date.now(); const h = await e.healthy(); h ? ok(`model loaded in ${Date.now() - t} ms`) : bad('the model files exist but would not load (run: node scripts/tajweed/inspect-model.mjs ai-models/model-int8.onnx ai-models/config.json)') }
else bad('not available: see the failures above')
