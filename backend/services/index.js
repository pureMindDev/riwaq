// Builds every service once and wires them together (a tiny dependency-injection container).
import { createQuranService } from './quranFoundation.js'
import { createMushafData } from './mushafData.js'
import { createAlquranCloud, createCombinedQuran } from './alquranCloud.js'
import { createRecitationEngine } from './recitationEngine.js'
import { createLetterEngine } from './letterEngine.js'
import { createLocalEngine } from './tajweed/engine.js'
import { createPlanItems } from './planItems.js'
import { createRevisionService } from './revisionService.js'
import { createMilestoneService } from './milestoneService.js'
import { createPassageService } from './passageService.js'
import { createStudentService } from './studentService.js'
import { createFoundationService } from './foundationService.js'
import { createAssessmentService } from './assessmentService.js'
import { createAuthService } from './authService.js'
import { createPlanService } from './planService.js'
import { createRecitationAssessmentService } from './recitationAssessmentService.js'

export function createServices({ config, fetchImpl }) {
  const qf = createQuranService({ config, fetchImpl })
  const quran = config.quranFallback.enabled ? createCombinedQuran({ primary: qf, fallback: createAlquranCloud({ apiUrl: config.quranFallback.apiUrl, fetchImpl }) }) : qf
  const engine = createRecitationEngine({ config, fetchImpl })
  // The separately hosted Python engine wins when its address is set; otherwise the in-process Tajweed engine is used if its model files are present.
  const remoteEngine = createLetterEngine({ config, fetchImpl })
  const letterEngine = remoteEngine.available ? remoteEngine : (() => { const local = createLocalEngine({ config }); return local.available ? local : remoteEngine })()
  const planItems = createPlanItems()
  const hooks = {}
  const revision = createRevisionService({ config, planItems, hooks })
  const milestones = createMilestoneService({ config, quran, revision })
  hooks.afterRevise = (userId, timezone) => milestones.evaluate(userId, timezone)
  const passages = createPassageService({ config, quran, milestones, planItems })
  const student = createStudentService({ quran, milestones })
  const foundation = createFoundationService({ config, planItems, letterEngine })
  const assessment = createAssessmentService()
  const auth = createAuthService({ config })
  const plan = createPlanService({ quran, passages, milestones, foundation, student })
  const recitation = createRecitationAssessmentService({ quran, engine, passages, letterEngine })
  return { config, quran, mushaf: createMushafData(), engine, letterEngine, planItems, revision, milestones, passages, student, foundation, assessment, auth, plan, recitation }
}
