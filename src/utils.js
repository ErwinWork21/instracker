/**
 * Format a date/timestamp for display.
 * Output: "1 October 2026, 15:32"
 */
export function formatDateTime(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  const months = [
    'January','February','March','April','May','June',
    'July','August','September','October','November','December'
  ]
  const day = d.getDate()
  const month = months[d.getMonth()]
  const year = d.getFullYear()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${day} ${month} ${year}, ${hh}:${mm}`
}

/**
 * Format a date only (no time).
 * Output: "1 October 2026"
 */
export function formatDate(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  const months = [
    'January','February','March','April','May','June',
    'July','August','September','October','November','December'
  ]
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`
}

/**
 * Returns true if the video editing alert should be shown.
 * Alert shows H+1 after Lesson 10 attendance.
 */
export function shouldShowVideoEditingAlert(lesson10AttendanceAt) {
  if (!lesson10AttendanceAt) return false
  const alertDate = new Date(lesson10AttendanceAt)
  alertDate.setDate(alertDate.getDate() + 1)
  alertDate.setHours(0, 0, 0, 0)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return today >= alertDate
}

/**
 * Count checked attendances from lessons array.
 */
export function countAttendance(lessons) {
  if (!lessons) return 0
  return lessons.filter(l => l.attendance).length
}

/**
 * Calculate Term / Subscription Status based on Progress Update and Video Editing statuses:
 * - If both are Completed:
 *   - Term 4 => 'Graduate'
 *   - Foundation 1-2, Term 1-3, Subscription 1..N => 'Completed'
 * - Otherwise => 'On Progress'
 */
export function computeTermStatus(termNumber, progressStatus, videoStatus) {
  if (progressStatus === 'Completed' && videoStatus === 'Completed') {
    return termNumber === 'Term 4' ? 'Graduate' : 'Completed'
  }
  return 'On Progress'
}

/**
 * Returns true if the student/program is Coder.
 */
export function isCoderProgram(program) {
  return program === 'Coder'
}

/**
 * Returns cycle configuration (Term vs Subscription, 10 vs 12 lessons, thresholds).
 */
export function getCycleConfig(program, term = null) {
  const isCoder = isCoderProgram(program)
  const totalLessons = term?.total_lessons || (isCoder ? 12 : 10)
  const isTwelve = totalLessons === 12
  return {
    isCoder,
    cycleLabel: isCoder ? 'Subscription' : 'Term',
    totalLessons,
    progressThreshold: isTwelve ? 10 : 8,
    lockedLessons: isTwelve ? [11, 12] : [9, 10],
    finalLessonNumber: totalLessons,
  }
}

/**
 * Returns tier key ('basic' | 'intermediate' | 'advance' | null) for a Coder level.
 */
export function getCoderLevelTier(level) {
  if (!level) return null
  if (level.startsWith('Basic')) return 'basic'
  if (level.startsWith('Intermediate')) return 'intermediate'
  if (level.startsWith('Advance')) return 'advance'
  return null
}

/**
 * Returns CSS tag class for a Coder level badge.
 */
export function getCoderLevelTagClass(level) {
  const tier = getCoderLevelTier(level)
  if (tier === 'basic') return 'tag-coder-basic'
  if (tier === 'intermediate') return 'tag-coder-intermediate'
  if (tier === 'advance') return 'tag-coder-advance'
  return ''
}

/**
 * Compute next sequential subscription name (e.g. Subscription 1 -> Subscription 2).
 */
export function getNextSubscriptionName(terms = []) {
  const maxNum = terms.reduce((max, t) => {
    const match = /^Subscription (\d+)$/.exec(t.term_number || '')
    if (!match) return max
    const num = parseInt(match[1], 10)
    return num > max ? num : max
  }, 0)
  return `Subscription ${maxNum + 1}`
}

