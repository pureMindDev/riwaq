import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'

// All configuration comes from environment variables. Nothing secret is hard-coded.
const ENVIRONMENTS = {
  prelive: { auth: 'https://prelive-oauth2.quran.foundation', api: 'https://apis-prelive.quran.foundation' },
  production: { auth: 'https://oauth2.quran.foundation', api: 'https://apis.quran.foundation' },
}

// A whole number of proxy hops. Anything else (including "true") is ignored: trusting every X-Forwarded-For
// value would let a client pick its own IP and sidestep the rate limit.
function parseTrustProxy(value) {
  return /^\d{1,2}$/.test(String(value ?? '').trim()) ? Number(value) : 0
}

export function loadConfig(env = process.env) {
  const environment = env.QF_ENV === 'production' ? 'production' : 'prelive'
  const urls = ENVIRONMENTS[environment]
  return {
    nodeEnv: env.NODE_ENV || 'development',
    port: Number(env.PORT) || 4000,
    corsOrigins: (env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
    mongoUri: env.MONGODB_URI || '',
    // How many reverse proxies sit in front of this server (0 = none). Needed behind Render/Railway/Nginx etc.,
    // otherwise every visitor shares the proxy's IP and the sign-in rate limit counts them all together.
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    auth: {
      sessionDays: Number(env.SESSION_DAYS) || 30,
      // Failed/new-account attempts allowed per IP in the window (set high only in tests).
      rateLimitMax: Number(env.AUTH_RATE_LIMIT_MAX) || 20,
      rateLimitWindowMs: 15 * 60 * 1000,
      // Live recitation checks (one every few seconds while reciting) per learner in the same window.
      liveRateLimitMax: Number(env.LIVE_RATE_LIMIT_MAX) || 600,
    },
    database: {
      // Answer 503 immediately while MongoDB is down. Tests that run with no database at all switch it off.
      failFast: env.DB_FAIL_FAST !== 'false',
    },
    uploads: {
      // Recording uploads per signed-in learner in the window (each one may be forwarded to a paid/limited engine).
      rateLimitMax: Number(env.UPLOAD_RATE_LIMIT_MAX) || 60,
      rateLimitWindowMs: 15 * 60 * 1000,
    },
    qf: {
      environment,
      clientId: env.QF_CLIENT_ID || '',
      clientSecret: env.QF_CLIENT_SECRET || '',
      authUrl: (env.QF_AUTH_URL || urls.auth).replace(/\/$/, ''),
      apiUrl: (env.QF_API_URL || urls.api).replace(/\/$/, ''),
      audioBaseUrl: env.QF_AUDIO_BASE_URL || 'https://verses.quran.com/',
      timeoutMs: 10000,
      // Surah/Juz metadata is kept in memory this long (the provider allows up to a week).
      metadataCacheSeconds: env.QF_CACHE_SECONDS === undefined ? 600 : Number(env.QF_CACHE_SECONDS),
    },
    // Second Qur'an source for Surahs the Quran Foundation account does not serve (prelive serves only 1 and 2).
    // Off unless QURAN_FALLBACK=alquran. See services/alquranCloud.js for its terms and what is unverified.
    quranFallback: {
      enabled: env.QURAN_FALLBACK === 'alquran',
      apiUrl: (env.ALQURAN_API_URL || 'https://api.alquran.cloud/v1').replace(/\/$/, ''),
    },
    muallim: {
      // DEVELOPMENT ONLY. When true, learners can mark things done without reciting to the Muallim.
      allowSelfDeclaration: env.ALLOW_SELF_DECLARATION === 'true',
    },
    // Optional AI letter check (the engine/ service wrapping Quran Muaalem). Separate from the Qur'an recitation engine.
    letterEngine: {
      url: (env.LETTER_ENGINE_URL || '').replace(/\/$/, ''),
      key: env.LETTER_ENGINE_KEY || '',
      timeoutMs: Number(env.LETTER_ENGINE_TIMEOUT_MS) || 20000,
      // How long "the engine is answering" is remembered before the quiz asks it again (0 in tests).
      healthTtlMs: env.LETTER_ENGINE_HEALTH_TTL_MS === undefined ? 30000 : Number(env.LETTER_ENGINE_HEALTH_TTL_MS),
      // Signs the "the checker said correct" receipt that spoken quiz questions need. Set it when running more than one
      // server (or restarting often); otherwise a random secret per process is used and receipts end on restart.
      proofSecret: env.LETTER_PROOF_SECRET || randomBytes(32).toString('hex'),
    },
    // The in-process AI checker (HisnLabs Tajweed v2, ONNX). Used only when no LETTER_ENGINE_URL is set and the model files exist.
    localEngine: {
      enabled: env.LOCAL_ENGINE !== 'off',
      modelPath: env.TAJWEED_MODEL_PATH || fileURLToPath(new URL('../ai-models/model-int8.onnx', import.meta.url)),
      configPath: env.TAJWEED_CONFIG_PATH || fileURLToPath(new URL('../ai-models/config.json', import.meta.url)),
      threads: Number(env.TAJWEED_THREADS) || 1,
    },
    recitation: {
      engineUrl: env.RECITATION_ENGINE_URL || '',
      timeoutMs: Number(env.RECITATION_ENGINE_TIMEOUT_MS) || 30000,
      validated: env.RECITATION_ENGINE_VALIDATED === 'true',
    },
  }
}
