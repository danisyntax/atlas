import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Check, Clock, Copy, HardDrive, Info, Loader2, Monitor, Moon, Palette, Pause, Play, RefreshCw,
  Save, Sparkles, Sun, User, CalendarDays, WandSparkles,
} from 'lucide-react'
import ProviderForm, { type AIInfo } from '../components/ProviderForm'
import { get, patch, post } from '../api'
import { useTheme, type ThemePref } from '../theme'
import { useToast } from '../components/toast'
import { ErrorState, Spinner } from '../components/ui'
import { cls, formatBytes, formatDateWithDay, formatTime, plural } from '../utils'

const THEMES: { key: ThemePref; label: string; desc: string; icon: React.ComponentType<any> }[] = [
  { key: 'light', label: 'Light', desc: 'Bright graphite & white glass', icon: Sun },
  { key: 'dark', label: 'Dark', desc: 'Deep graphite with soft glow', icon: Moon },
  { key: 'system', label: 'System', desc: 'Follows your device', icon: Monitor },
]

export default function Settings() {
  const { toast } = useToast()
  const navigate = useNavigate()
  const { hash } = useLocation()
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
  const load = () => {
    setError('')
    get('/settings').then((d) => {
      setData(d); setName(d.user_name || ''); setMinutes(d.daily_minutes || 60); setSessions(d.sessions || []); setPausedDates(d.paused_dates || [])
    }).catch((e) => setError(e.message))
  }
  useEffect(() => {
    load()
    // A provider save or a top-bar mode change must leave the other drafts alone.
    const updateAI = ({ detail: ai }: CustomEvent<AIInfo>) => {
      setData((current: any) => current && { ...current, ai })
    }
    window.addEventListener('atlas:ai-updated', updateAI)
    return () => window.removeEventListener('atlas:ai-updated', updateAI)
  }, [])
  useEffect(() => {
    if (data && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [!!data, hash])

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

  if (error) return <div className="page"><div className="card"><ErrorState message={error} onRetry={load} /></div></div>
  if (!data) return <div className="page"><div className="card card-pad"><div className="empty-state"><Spinner size={22} /><p>Loading settings…</p></div></div></div>

  const today = new Date().toISOString().slice(0, 10)
  const isPausedToday = pausedDates.includes(today)
  const storage = data.storage
  const ai = data.ai
  const statusBadge = ai.status === 'online' ? { cls: 'green', label: 'Online' } : ai.status === 'offline' ? { cls: 'outline', label: 'Offline mode' } : { cls: 'orange', label: 'Online · key needed' }

  return (
    <div className="page settings-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-sub">Manage your study plan, appearance, files and AI connection.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => navigate('/setup')}><WandSparkles /> Open setup</button>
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
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" maxLength={40} />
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

          <section className="card card-pad" id="sessions">
            <div className="card-header">
              <div><h2 className="card-title"><CalendarDays /> Exam sessions</h2><div className="card-sub">Enter the dates you know. Leave a date blank to hide it from your countdown.</div></div>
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
              <div><h2 className="card-title"><Sparkles /> AI &amp; mode</h2><div className="card-sub">{ai.mode === 'offline' ? 'Offline study' : ai.provider_label + ' · ' + ai.model_label}</div></div>
              <span className={cls('badge', statusBadge.cls)}>{statusBadge.label}</span>
            </div>
            <ProviderForm initial={ai} />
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
            <div className="grade-note"><Info size={14} /> Back up the whole data folder to keep your library, progress and settings together.</div>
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
