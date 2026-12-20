import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle, Check, CheckCircle2, Clock, Copy, Eye, EyeOff, FolderOpen, HardDrive, Info, KeyRound, Loader2, Monitor, Moon,
  Palette, Pause, Play, RefreshCw, Save, Sparkles, Sun, Trash2, User, Wifi, WifiOff, CalendarDays,
} from 'lucide-react'
import { get, patch, post, put } from '../api'
import { useTheme, type ThemePref } from '../theme'
import { useToast } from '../components/toast'
import { ErrorState, Spinner } from '../components/ui'
import { cls, formatBytes, formatDateWithDay, formatTime, plural } from '../utils'

const THEMES: { key: ThemePref; label: string; desc: string; icon: React.ComponentType<any> }[] = [
  { key: 'light', label: 'Light', desc: 'Bright graphite & white glass', icon: Sun },
  { key: 'dark', label: 'Dark', desc: 'Deep graphite with soft glow', icon: Moon },
  { key: 'system', label: 'System', desc: 'Follows your Mac appearance', icon: Monitor },
]

const EFFORT_OPTIONS = [
  { key: 'default', label: 'Default', note: 'Lets the model choose its own balance of speed and reasoning.' },
  { key: 'low', label: 'Low', note: 'Fastest replies with lighter reasoning — good for quick checks.' },
  { key: 'high', label: 'High', note: 'More reasoning before answering — good for feedback and analysis.' },
  { key: 'max', label: 'Max', note: 'Deepest reasoning and slowest replies — best for tricky exam answers.' },
]

const DEFAULT_ENDPOINTS = [
  {
    id: 'go', short: 'Go subscription', label: 'OpenCode Go subscription',
    url: 'https://opencode.ai/inference/go/openai/v1',
    note: 'Uses your Go, Go Plus or Go Teams plan allowance — not your cash balance.',
  },
  {
    id: 'api', short: 'API balance', label: 'OpenCode API (pay-as-you-go balance)',
    url: 'https://opencode.ai/inference/openai/v1',
    note: 'Uses pay-as-you-go credits from your OpenCode balance — not a Go subscription.',
  },
]

const DEFAULT_BASE_URL = DEFAULT_ENDPOINTS[0].url

function endpointKind(url: string): 'go' | 'api' | 'custom' {
  const b = (url || '').trim().replace(/\/+$/, '').toLowerCase()
  if (b === DEFAULT_ENDPOINTS[0].url || b.includes('/go/') || b.endsWith('/go/v1')) return 'go'
  if (b === DEFAULT_ENDPOINTS[1].url || b.endsWith('/inference/openai/v1') || b.endsWith('/zen/v1')) return 'api'
  return 'custom'
}

export default function Settings() {
  const { toast } = useToast()
  const navigate = useNavigate()
  const { pref, setPref } = useTheme()
  const [data, setData] = useState<any | null>(null)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [minutes, setMinutes] = useState(60)
  const [sessions, setSessions] = useState<any[]>([])
  const [savingName, setSavingName] = useState(false)
  const [savingPlan, setSavingPlan] = useState(false)
  const [savingSessions, setSavingSessions] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [pausedDates, setPausedDates] = useState<string[]>([])
  const [aiForm, setAiForm] = useState({
    mode: 'online', modelSelect: 'deepseek-v4.1-flash', customModel: '', effort: 'default', apiKey: '',
    baseUrl: DEFAULT_BASE_URL, endpointPreset: 'go' as 'go' | 'api' | 'custom',
  })
  const [showKey, setShowKey] = useState(false)
  const [savingAi, setSavingAi] = useState(false)
  const [testingAi, setTestingAi] = useState(false)
  const [aiTest, setAiTest] = useState<{ ok: boolean; text: string } | null>(null)

  const applyAi = (info: any) => {
    const presets = info?.models || []
    const isPreset = presets.some((m: any) => m.id === info.model)
    const baseUrl = info?.base_url || DEFAULT_BASE_URL
    const kind = info?.endpoint_kind === 'go' || info?.endpoint_kind === 'api' ? info.endpoint_kind : endpointKind(baseUrl)
    setAiForm({
      mode: info?.mode || 'online',
      modelSelect: isPreset ? info.model : 'custom',
      customModel: isPreset ? '' : (info?.model || ''),
      effort: info?.effort || 'default',
      apiKey: '',
      baseUrl,
      endpointPreset: kind,
    })
  }

  const chooseEndpoint = (id: 'go' | 'api' | 'custom') => {
    if (id === 'custom') { setAiForm((f) => ({ ...f, endpointPreset: 'custom' })); return }
    const presets = data?.ai?.endpoint_presets || DEFAULT_ENDPOINTS
    const preset = presets.find((p: any) => p.id === id)
    setAiForm((f) => ({ ...f, endpointPreset: id, baseUrl: preset?.url || (id === 'go' ? DEFAULT_ENDPOINTS[0].url : DEFAULT_ENDPOINTS[1].url) }))
    setAiTest(null)
  }

  const load = () => {
    setError('')
    get('/settings').then((d) => {
      setData(d); setName(d.user_name || ''); setMinutes(d.daily_minutes || 60); setSessions(d.sessions || []); setPausedDates(d.paused_dates || [])
      applyAi(d.ai)
    }).catch((e) => setError(e.message))
  }
  useEffect(() => { load() }, [])

  const saveName = async () => {
    setSavingName(true)
    try { const d = await patch('/settings', { user_name: name }); setData(d); setName(d.user_name); toast('Name saved') }
    catch (e: any) { toast(e.message || 'Could not save', 'error') } finally { setSavingName(false) }
  }

  const savePlan = async (val = minutes) => {
    setSavingPlan(true)
    try { const d = await patch('/settings', { daily_minutes: val }); setData(d); setMinutes(d.daily_minutes); toast(`Daily limit set to ${d.daily_minutes} minutes`) }
    catch (e: any) { toast(e.message || 'Could not save', 'error') } finally { setSavingPlan(false) }
  }

  const saveSessions = async () => {
    setSavingSessions(true)
    try {
      const d = await patch('/settings', { sessions: sessions.map((s: any) => ({ id: s.id, date: s.date, start_time: s.start_time, end_time: s.end_time, room: s.room })) })
      setData(d); setSessions(d.sessions); toast('Exam schedule updated'); window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) { toast(e.message || 'Could not save schedule', 'error') } finally { setSavingSessions(false) }
  }

  const updateSession = (id: string, field: string, value: string) => setSessions((prev) => prev.map((s) => s.id === id ? { ...s, [field]: value } : s))

  const chooseTheme = (p: ThemePref) => { setPref(p); toast(`${p === 'system' ? 'System' : p[0].toUpperCase() + p.slice(1)} appearance applied`) }

  const scanInbox = async () => {
    setScanning(true)
    try {
      const r = await post('/library/scan-inbox')
      toast(r.files ? `Inbox scanned: ${plural(r.files, 'new file')}` : 'Inbox scanned — no new files')
      setData((prev: any) => prev ? { ...prev, storage: r.storage } : prev)
      window.dispatchEvent(new CustomEvent('atlas:library-updated'))
    } catch (e: any) { toast(e.message || 'Could not scan inbox', 'error') } finally { setScanning(false) }
  }

  const togglePauseToday = async () => {
    const today = new Date().toISOString().slice(0, 10)
    try {
      const r = await post('/plan/pause', { date: today, paused: !pausedDates.includes(today) })
      const d = await get('/settings')
      setData(d); setPausedDates(d.paused_dates || [])
      toast(r.paused ? 'Today paused' : 'Today resumed')
    } catch (e: any) { toast(e.message || 'Could not update', 'error') }
  }

  const copy = (text: string, label: string) => { navigator.clipboard?.writeText(text); toast(`${label} copied`) }

  const aiBody = () => {
    const model = aiForm.modelSelect === 'custom' ? aiForm.customModel.trim() : aiForm.modelSelect
    const body: Record<string, any> = { mode: aiForm.mode, model, effort: aiForm.effort, base_url: aiForm.baseUrl.trim() }
    if (aiForm.apiKey.trim()) body.api_key = aiForm.apiKey.trim()
    return body
  }

  const persistAi = async (silent = false) => {
    const model = aiForm.modelSelect === 'custom' ? aiForm.customModel.trim() : aiForm.modelSelect
    if (!model) { toast('Choose a model or enter a model ID', 'error'); return null }
    if (aiForm.apiKey.trim() && !aiForm.apiKey.trim().startsWith('oc_') && !window.confirm('OpenCode keys usually start with “oc_”. Save this key anyway?')) return null
    setSavingAi(true)
    try {
      const res = await put('/settings/ai', aiBody())
      setData((prev: any) => prev ? { ...prev, ai: res.ai } : prev)
      applyAi(res.ai)
      window.dispatchEvent(new CustomEvent('atlas:ai-updated'))
      if (!silent) toast('AI settings saved')
      return res.ai
    } catch (e: any) {
      toast(e.message || 'Could not save AI settings', 'error')
      return null
    } finally {
      setSavingAi(false)
    }
  }

  const testAi = async () => {
    setTestingAi(true); setAiTest(null)
    try {
      // Save what's on screen first so the connection test uses the selected model, effort and key.
      const saved = await persistAi(true)
      if (!saved) return
      if (saved.mode === 'offline') { setAiTest({ ok: false, text: 'Switch to Online mode to test — offline mode never calls the AI provider.' }); return }
      if (!saved.has_key) { setAiTest({ ok: false, text: 'Add your OpenCode API key first, then test again.' }); return }
      const r = await post('/settings/ai/test')
      if (r.ok) {
        if (r.ai) {
          setData((prev: any) => (prev ? { ...prev, ai: r.ai } : prev))
          applyAi(r.ai)
          window.dispatchEvent(new CustomEvent('atlas:ai-updated'))
        }
        const via = r.endpoint_kind === 'go' ? 'OpenCode Go' : r.endpoint_kind === 'api' ? 'OpenCode API balance' : (r.base_url || 'custom endpoint')
        const switched = r.note ? ` ${r.note}` : ''
        setAiTest({ ok: true, text: `Connected via ${via} to ${r.model_label || r.model} (effort ${r.effort}) — it replied “${r.reply}”.${switched}` })
        toast(r.switched_base_url ? 'Connected — Atlas switched to the endpoint that matches your plan' : 'AI connection works')
      } else {
        setAiTest({ ok: false, text: r.error || 'Connection failed' })
      }
    } catch (e: any) {
      setAiTest({ ok: false, text: e.message || 'Connection failed' })
    } finally {
      setTestingAi(false)
    }
  }

  const removeSavedKey = async () => {
    if (!window.confirm('Remove the API key saved in Atlas settings? Your .env key (if any) stays as fallback.')) return
    try {
      const res = await put('/settings/ai', { clear_key: true })
      setData((prev: any) => prev ? { ...prev, ai: res.ai } : prev)
      applyAi(res.ai)
      setAiTest(null)
      window.dispatchEvent(new CustomEvent('atlas:ai-updated'))
      toast('Saved API key removed')
    } catch (e: any) { toast(e.message || 'Could not remove key', 'error') }
  }

  if (error) return <div className="page"><div className="card"><ErrorState message={error} onRetry={load} /></div></div>
  if (!data) return <div className="page"><div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Loading settings…</p></div></div></div>

  const today = new Date().toISOString().slice(0, 10)
  const isPausedToday = pausedDates.includes(today)
  const storage = data.storage
  const ai = data.ai
  const endpointPresets = ai.endpoint_presets?.length ? ai.endpoint_presets : DEFAULT_ENDPOINTS
  const endpointActive = endpointPresets.find((p: any) => p.id === aiForm.endpointPreset)
  const endpointNote = endpointActive?.note || 'Custom OpenCode-compatible endpoint.'
  const currentEndpointLabel = ai.endpoint_kind === 'go' ? 'OpenCode Go' : ai.endpoint_kind === 'api' ? 'OpenCode API balance' : 'custom endpoint'
  const statusBadge = ai.status === 'online' ? { cls: 'green', label: 'Online' } : ai.status === 'offline' ? { cls: 'outline', label: 'Offline mode' } : { cls: 'orange', label: 'Online · key needed' }

  return (
    <div className="page settings-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">Make Atlas fit how you revise. Everything here is stored locally on this Mac.</p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="stack">
          <section className="card card-pad">
            <div className="card-header"><h2 className="card-title"><Palette /> Appearance</h2><span className="card-sub">Current: {pref === 'system' ? 'System' : pref}</span></div>
            <div className="theme-options">
              {THEMES.map((t) => {
                const Icon = t.icon
                return (
                  <button key={t.key} className={cls('theme-option', pref === t.key && 'active')} onClick={() => chooseTheme(t.key)}>
                    <span className={cls('theme-swatch', t.key)}><Icon /></span>
                    <strong>{t.label}</strong>
                    <small>{t.desc}</small>
                    {pref === t.key && <span className="theme-check"><Check size={13} /></span>}
                  </button>
                )
              })}
            </div>
            <div className="grade-note"><Info size={14} /> SF Pro on Apple devices, spring transitions and reduced-motion support are built in.</div>
          </section>

          <section className="card card-pad">
            <div className="card-header"><h2 className="card-title"><User /> Your name</h2></div>
            <div className="settings-inline">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="danisyntax" maxLength={40} />
              <button className="btn btn-primary" onClick={saveName} disabled={savingName || !name.trim() || name.trim() === data.user_name}>{savingName ? <Loader2 className="spin" /> : <Save />} Save</button>
            </div>
          </section>

          <section className="card card-pad">
            <div className="card-header">
              <div><h2 className="card-title"><Clock /> Daily study limit</h2><div className="card-sub">Hard-capped at 60 minutes. Short focused blocks beat long cramming.</div></div>
              <span className="badge unit4">{minutes} min / day</span>
            </div>
            <div className="settings-slider-row">
              <input type="range" min={15} max={60} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
              <div className="settings-presets">
                {[30, 45, 60].map((m) => <button key={m} className={cls('chip', minutes === m && 'active')} onClick={() => { setMinutes(m); savePlan(m) }}>{m} min</button>)}
              </div>
            </div>
            <div className="settings-slider-foot">
              <span className="card-sub">Plan tasks are generated to fit inside this limit — never above one hour.</span>
              <button className="btn btn-secondary btn-sm" onClick={() => savePlan()} disabled={savingPlan || minutes === data.daily_minutes}>{savingPlan ? <Loader2 className="spin" /> : <Save />} Save limit</button>
            </div>
            <div className="settings-pause-row">
              <div><strong>Pause today</strong><span className="card-sub">Skip the plan for {formatDateWithDay(today)} — nothing piles up tomorrow.</span></div>
              <button className={cls('btn btn-sm', isPausedToday ? 'btn-primary' : 'btn-secondary')} onClick={togglePauseToday}>{isPausedToday ? <Play /> : <Pause />} {isPausedToday ? 'Resume today' : 'Pause today'}</button>
            </div>
            {pausedDates.length > 0 && (
              <div className="paused-chips"><span className="card-sub">Paused dates:</span>{pausedDates.map((d) => <span className="chip" key={d}>{formatDateWithDay(d)}</span>)}</div>
            )}
          </section>

          <section className="card card-pad">
            <div className="card-header">
              <div><h2 className="card-title"><CalendarDays /> Exam sessions</h2><div className="card-sub">Five fixed sessions across Units 3 and 4. Edit here if your college changes a room or time.</div></div>
              <button className="btn btn-primary btn-sm" onClick={saveSessions} disabled={savingSessions}>{savingSessions ? <Loader2 className="spin" /> : <Save />} Save schedule</button>
            </div>
            <div className="session-edit-list">
              {sessions.map((s: any) => (
                <div key={s.id} className={cls('session-edit-row', s.unit_id)}>
                  <div className="session-edit-label"><span className={cls('dot', s.unit_id === 'unit3' ? 'unit3' : 'unit4')} /> <strong>{s.label}</strong><small>{s.part} · {s.code}</small></div>
                  <label><span>Date</span><input className="input input-sm" type="date" value={s.date} onChange={(e) => updateSession(s.id, 'date', e.target.value)} /></label>
                  <label><span>Start</span><input className="input input-sm" type="time" value={s.start_time} onChange={(e) => updateSession(s.id, 'start_time', e.target.value)} /></label>
                  <label><span>End</span><input className="input input-sm" type="time" value={s.end_time} onChange={(e) => updateSession(s.id, 'end_time', e.target.value)} /></label>
                  <label><span>Room</span><input className="input input-sm" value={s.room} onChange={(e) => updateSession(s.id, 'room', e.target.value)} /></label>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="card card-pad ai-settings-card" id="ai">
            <div className="card-header">
              <div><h2 className="card-title"><Sparkles /> AI &amp; mode</h2><div className="card-sub">Choose whether Atlas stays on this Mac or talks to the AI.</div></div>
              <span className={cls('badge', statusBadge.cls)}>{statusBadge.label}</span>
            </div>

            <div className="ai-config-ok">
              <div className={cls('stat-icon', ai.status === 'online' ? 'green' : ai.status === 'needs-key' ? 'orange' : 'blue')}>
                {ai.status === 'online' ? <CheckCircle2 /> : ai.status === 'offline' ? <WifiOff /> : <KeyRound />}
              </div>
              <div style={{ minWidth: 0 }}>
                <strong>{ai.model_label || ai.model}</strong>
                <p className="card-sub">
                  {ai.status === 'offline' ? 'Offline mode — local lessons, labs, PDFs and smart rules only.'
                    : ai.configured ? `Online · ${currentEndpointLabel} · effort ${EFFORT_OPTIONS.find((e) => e.key === ai.effort)?.label || ai.effort} · key ${ai.key_source === 'env' ? 'from .env' : 'saved in Settings'} (${ai.key_hint})`
                      : 'Online mode needs an OpenCode API key — paste it below.'}
                </p>
              </div>
            </div>

            <div className="ai-form-section">
              <div className="ai-form-label">Mode</div>
              <div className="ai-mode-grid">
                <button type="button" className={cls('ai-mode-option', aiForm.mode === 'offline' && 'active')} onClick={() => setAiForm({ ...aiForm, mode: 'offline' })}>
                  <WifiOff />
                  <div><strong>Offline</strong><small>No AI or web requests. Everything works with local content.</small></div>
                </button>
                <button type="button" className={cls('ai-mode-option', aiForm.mode === 'online' && 'active')} onClick={() => setAiForm({ ...aiForm, mode: 'online' })}>
                  <Wifi />
                  <div><strong>Online</strong><small>AI feedback, script analysis and optional web fallback.</small></div>
                </button>
              </div>
            </div>

            <div className="ai-form-section">
              <label className="ai-field"><span>OpenCode API key</span>
                <div className="ai-key-input">
                  <input
                    className="input" type={showKey ? 'text' : 'password'} value={aiForm.apiKey} autoComplete="off" spellCheck={false}
                    onChange={(e) => setAiForm({ ...aiForm, apiKey: e.target.value })}
                    placeholder={ai.has_key ? `Key saved (${ai.key_hint}) — type a new key to replace` : 'oc_sk_… paste your key'}
                  />
                  <button type="button" className="icon-btn" onClick={() => setShowKey((v) => !v)} title={showKey ? 'Hide key' : 'Show key'} aria-label={showKey ? 'Hide key' : 'Show key'}>{showKey ? <EyeOff /> : <Eye />}</button>
                </div>
              </label>
              <p className="card-sub">Saved only on this Mac and never sent back to the browser. {ai.has_key ? (ai.key_source === 'env' ? 'A key from .env is active; saving a key here overrides it.' : 'A key is already saved.') : 'You can also use the top-bar Online/Offline switch any time.'}</p>
            </div>

            <div className="ai-form-grid">
              <label className="ai-field"><span>Model</span>
                <select className="select" value={aiForm.modelSelect} onChange={(e) => setAiForm({ ...aiForm, modelSelect: e.target.value })}>
                  {(ai.models || []).map((m: any) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  <option value="custom">Custom model ID…</option>
                </select>
                <small className="ai-field-note">{(ai.models || []).find((m: any) => m.id === aiForm.modelSelect)?.note || 'Enter any model ID that your OpenCode key can use.'}</small>
              </label>
              {aiForm.modelSelect === 'custom' && (
                <label className="ai-field"><span>Custom model ID</span>
                  <input className="input" value={aiForm.customModel} onChange={(e) => setAiForm({ ...aiForm, customModel: e.target.value })} placeholder="deepseek-v4.1-flash" spellCheck={false} />
                </label>
              )}
            </div>

            <div className="ai-form-section">
              <div className="ai-form-label">Effort</div>
              <div className="seg ai-effort-seg" role="group" aria-label="Reasoning effort">
                {EFFORT_OPTIONS.map((e) => (
                  <button type="button" key={e.key} className={cls(aiForm.effort === e.key && 'active')} onClick={() => setAiForm({ ...aiForm, effort: e.key })}>{e.label}</button>
                ))}
              </div>
              <p className="card-sub ai-effort-note">{EFFORT_OPTIONS.find((e) => e.key === aiForm.effort)?.note}</p>
            </div>

            <div className="ai-form-section">
              <div className="ai-form-label">OpenCode plan / endpoint</div>
              <div className="seg ai-endpoint-seg" role="group" aria-label="OpenCode billing endpoint">
                {endpointPresets.map((p: any) => (
                  <button type="button" key={p.id} className={cls(aiForm.endpointPreset === p.id && 'active')} onClick={() => chooseEndpoint(p.id)} title={p.url}>{p.short || p.label}</button>
                ))}
                <button type="button" className={cls(aiForm.endpointPreset === 'custom' && 'active')} onClick={() => chooseEndpoint('custom')}>Custom</button>
              </div>
              {aiForm.endpointPreset === 'custom' ? (
                <label className="ai-field"><span>Custom API base URL</span>
                  <input className="input" value={aiForm.baseUrl} onChange={(e) => setAiForm({ ...aiForm, baseUrl: e.target.value, endpointPreset: 'custom' })} placeholder="https://opencode.ai/inference/go/openai/v1" spellCheck={false} />
                </label>
              ) : (
                <p className="card-sub ai-effort-note">{endpointNote} <code className="ai-endpoint-url">{aiForm.baseUrl}</code></p>
              )}
              <p className="card-sub">The same OpenCode key works on both endpoints but each bills differently. Pick the one for your plan — or if you leave the wrong one selected, <strong>Test connection</strong> detects your plan from the error and switches automatically.</p>
            </div>

            {aiTest && (
              <div className={cls('ai-test-result', aiTest.ok ? 'ok' : 'bad')}>
                {aiTest.ok ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />} <span>{aiTest.text}</span>
              </div>
            )}

            <div className="ai-settings-actions">
              <button type="button" className="btn btn-primary" onClick={() => persistAi()} disabled={savingAi || testingAi}>{savingAi ? <Loader2 className="spin" /> : <Save />} Save AI settings</button>
              <button type="button" className="btn btn-secondary" onClick={testAi} disabled={savingAi || testingAi}>{testingAi ? <Loader2 className="spin" /> : <RefreshCw />} Test connection</button>
              {ai.key_source === 'settings' && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={removeSavedKey}><Trash2 /> Remove saved key</button>
              )}
            </div>
            <div className="grade-note"><Info size={14} /> Test connection saves these fields first, then sends a tiny “OK” prompt using {aiForm.modelSelect === 'custom' ? (aiForm.customModel || 'your model') : ((ai.models || []).find((m: any) => m.id === aiForm.modelSelect)?.label || aiForm.modelSelect)} at {EFFORT_OPTIONS.find((e) => e.key === aiForm.effort)?.label} effort.</div>
          </section>

          <section className="card card-pad">
            <div className="card-header"><h2 className="card-title"><HardDrive /> Library &amp; storage</h2><span className="badge outline">{formatBytes(storage.library_bytes)} / {formatBytes(storage.limit_bytes)}</span></div>
            <div className="progress" style={{ marginBottom: 12 }}><span style={{ width: `${Math.min(100, (storage.library_bytes / storage.limit_bytes) * 100)}%` }} /></div>
            <div className="storage-stats">
              <div><span>Files indexed</span><strong>{storage.file_count}</strong></div>
              <div><span>Waiting confirmation</span><strong>{storage.pending_sort}</strong></div>
              <div><span>Uploaded material</span><strong>{formatBytes(storage.uploaded_bytes)}</strong></div>
            </div>
            <div className="path-row">
              <div><span className="eyebrow">Bulk inbox folder</span><code>{data.paths.inbox}</code></div>
              <div className="path-actions"><button className="icon-btn" title="Copy inbox path" onClick={() => copy(data.paths.inbox, 'Inbox path')}><Copy /></button><button className="btn btn-secondary btn-sm" onClick={scanInbox} disabled={scanning}>{scanning ? <Loader2 className="spin" /> : <RefreshCw />} Scan inbox</button></div>
            </div>
            <div className="path-row">
              <div><span className="eyebrow">Data folder (SQLite + library)</span><code>{data.paths.data}</code></div>
              <div className="path-actions"><button className="icon-btn" title="Copy data path" onClick={() => copy(data.paths.data, 'Data path')}><Copy /></button></div>
            </div>
            <div className="grade-note"><Info size={14} /> Everything lives in that one folder — back it up or copy it to a Docker volume on your homeserver later.</div>
          </section>

          <section className="card card-pad about-card">
            <div className="brand-mark" style={{ width: 42, height: 42, borderRadius: 13 }}>
              <svg viewBox="0 0 24 24" fill="none"><path d="M12 3.2 4.2 20.2h3.5l1.5-3.6h5.6l1.5 3.6h3.5L12 3.2Zm-1.7 10.5L12 9.6l1.7 4.1h-3.4Z" fill="currentColor" /><circle cx="18.6" cy="5.6" r="2.1" fill="currentColor" opacity=".65" /></svg>
            </div>
            <div>
              <strong>Atlas · v{data.version}</strong>
              <p className="card-sub">Personal revision hub for Pearson BTEC L3 Computing Units 3 (31770H) and 4 (31771H). Local-first, single-user, Docker-ready.</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
