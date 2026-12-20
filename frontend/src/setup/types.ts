import type { AIInfo } from '../components/ProviderForm'
import type { ThemePref } from '../theme'

export type Unit = 'unit3' | 'unit4'
export type Destination = Unit | 'inbox'
export type SettingsData = { user_name: string; setup_complete: boolean; theme: ThemePref; ai: AIInfo }
export type MarkField = { key: string; name: string; max: number; mark: number | null }
export type Grade = {
  id: Unit
  short: string
  max_marks: number
  total_override: number | null
  total: number | null
  components?: MarkField[]
  parts?: MarkField[]
}
export type Starter = {
  id: string
  name: string
  unit_id: Destination
  sort_status: 'confirmed' | 'pending' | 'inbox'
  confidence: number
  sort_reason: string
  preview_type: string
  ext: string
}
export type SuggestedMarks = {
  unit_id: Unit
  total: number | null
  breakdown: Record<string, number>
  confidence: number
  source: string
}
export type Imports = { files: Starter[]; candidates: SuggestedMarks[] }
export type Scores = Record<string, number | null>
export type MarkDraft = {
  expanded?: boolean
  edited?: 'total' | 'breakdown'
  total?: number | null
  breakdown?: Scores
}
export type MarkDrafts = Partial<Record<Unit, MarkDraft>>
