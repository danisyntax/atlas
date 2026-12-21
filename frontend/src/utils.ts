export function cls(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function gbp(value: number): string {
  const v = Number(value) || 0
  if (Number.isInteger(v)) return `£${v.toLocaleString('en-GB')}`
  return `£${v.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function formatDateLong(d: Date): string {
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  if (isNaN(d.getTime())) return iso
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export function formatDateWithDay(iso: string): string {
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  if (isNaN(d.getTime())) return iso
  return `${DAYS_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export function formatTime(t: string): string {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  const suffix = h >= 12 ? 'pm' : 'am'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`
}

export function formatWhen(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export function countdownParts(targetIso: string, now: Date = new Date()): { days: number; hours: number; mins: number; secs: number; late: boolean } {
  const target = new Date(targetIso)
  let ms = target.getTime() - now.getTime()
  const late = ms < 0
  if (late) ms = 0
  const totalSecs = Math.floor(ms / 1000)
  return {
    days: Math.floor(totalSecs / 86400),
    hours: Math.floor((totalSecs % 86400) / 3600),
    mins: Math.floor((totalSecs % 3600) / 60),
    secs: totalSecs % 60,
    late,
  }
}

export function unitLabel(unitId?: string | null): string {
  if (unitId === 'unit4') return 'Unit 4'
  if (unitId === 'unit3') return 'Unit 3'
  if (unitId === 'inbox') return 'Inbox · General'
  if (unitId === 'exams') return 'Exam papers'
  return ''
}

export function unitColor(unitId?: string | null): 'blue' | 'purple' | 'teal' | 'gray' | 'exam' {
  if (unitId === 'unit4') return 'blue'
  if (unitId === 'unit3') return 'purple'
  if (unitId === 'inbox') return 'teal'
  if (unitId === 'exams') return 'exam'
  return 'gray'
}

export function fileIconKind(ext: string): string {
  const e = (ext || '').toLowerCase()
  if (e === 'pdf') return 'pdf'
  if (['doc', 'docx', 'rtf', 'txt', 'md'].includes(e)) return 'doc'
  if (['ppt', 'pptx'].includes(e)) return 'slides'
  if (['xls', 'xlsx', 'xlsm', 'csv'].includes(e)) return 'sheet'
  if (['zip', 'rar', '7z'].includes(e)) return 'archive'
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'heic'].includes(e)) return 'image'
  if (['py', 'js', 'ts', 'html', 'css', 'json', 'xml'].includes(e)) return 'code'
  if (['mpp'].includes(e)) return 'project'
  return 'file'
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}
