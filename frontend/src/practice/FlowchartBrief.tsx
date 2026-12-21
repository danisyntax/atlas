import React from 'react'
import { Calculator, Database, Lightbulb, ListChecks, Target, Workflow } from 'lucide-react'
import { InlineText } from '../components/ui'
import { gbp } from '../utils'
import './flowchart-brief.css'

interface FlowTask { label?: string; marks?: number; prompt?: string }

function splitFact(fact: string): { label: string; value: string } {
  const text = (fact || '').trim()
  const m = /^\*\*(.+?):\*\*\s*(.*)$/s.exec(text)
  if (m) return { label: m[1], value: m[2] }
  const m2 = /^\*\*(.+?)\*\*\s*(.*)$/s.exec(text)
  if (m2) return { label: m2[1], value: m2[2] }
  return { label: '', value: text }
}

function valueChips(value: string): string[] | null {
  const clean = value.trim()
  if (!clean) return null
  const parts = clean.split(/\s*[·•]\s*/).filter(Boolean)
  if (parts.length < 2 || parts.some((p) => p.length > 74)) return null
  return parts.map((p, i) => (i === parts.length - 1 ? p.replace(/\.$/, '') : p))
}

function fmtPower(p: number): string {
  return Number.isInteger(p) ? String(p) : String(p)
}

function FlowTaskCard({ task, fallback, minutes }: { task?: FlowTask | null; fallback?: string; minutes?: number }) {
  const prompt = task?.prompt || fallback || ''
  return (
    <section className="fb-task-card" aria-label="Your flowchart task">
      <div className="fb-task-head">
        <span className="fb-task-icon"><Workflow size={15} /></span>
        <div>
          <strong>Activity 1 · Flowchart</strong>
          <span>{task?.marks ?? 10} marks{minutes ? ` · about ${minutes} min` : ''}</span>
        </div>
      </div>
      <p className="fb-task-prompt"><InlineText text={prompt} /></p>
    </section>
  )
}

function SolarKeyData({ scenario }: { scenario: any }) {
  const params = scenario.params || {}
  const prices = scenario.prices || {}
  const bands: any[] = scenario.bands || scenario.exam?.bands || []
  const facts: string[] = scenario.exam?.key_facts || []
  const len = params.length || {}
  const wid = params.width || {}
  const lengthText = len.min != null && len.max != null ? `${len.min}–${len.max} m` : null
  const widthText = wid.min != null && wid.max != null ? `${wid.min}–${wid.max} m` : null
  const panelPrice = params.panel_price ?? prices.panel
  const inverterPrice = params.inverter_price ?? prices.inverter
  const noMatch = params.no_match
  const extraFacts = facts.filter((f) => {
    const label = splitFact(f).label.toLowerCase()
    return label && !/^(roof length|roof width|bands|quote formula|no matching band|area)/.test(label)
  })

  return (
    <>
      {(lengthText || widthText) && (
        <section className="fb-section" aria-label="Roof limits">
          <div className="fb-section-title"><Target size={13} /> Roof limits</div>
          <div className="fb-limits">
            {lengthText && <div className="fb-limit"><span>Roof length</span><strong>{lengthText}</strong></div>}
            {widthText && <div className="fb-limit"><span>Roof width</span><strong>{widthText}</strong></div>}
            <div className="fb-limit fb-limit-note"><span>Area</span><strong>length × width</strong></div>
          </div>
        </section>
      )}

      {bands.length > 0 && (
        <section className="fb-section" aria-label="Area bands">
          <div className="fb-section-title"><Database size={13} /> Area bands</div>
          <div className="fb-table-wrap">
            <table className="fb-table">
              <thead>
                <tr>
                  <th>Area</th><th>Panels</th><th>Power</th><th>Install</th><th>Total</th>
                </tr>
              </thead>
              <tbody>
                {bands.map((b: any) => {
                  const total = b.total ?? (panelPrice != null ? Number(panelPrice) * Number(b.panels) + Number(inverterPrice ?? 0) + Number(b.install) : null)
                  return (
                    <tr key={b.range || b.label}>
                      <td><strong>{b.range || b.label}</strong></td>
                      <td>{b.panels}</td>
                      <td>{fmtPower(b.power)} kW</td>
                      <td>{gbp(b.install)}</td>
                      <td className="fb-total-cell">{total != null ? gbp(total) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="fb-section" aria-label="Price and output rules">
        <div className="fb-section-title"><Calculator size={13} /> Rules</div>
        <div className="fb-rule-list">
          {panelPrice != null && (
            <div className="fb-rule">
              <span>Quote</span>
              <strong>{gbp(panelPrice)} × panels + {gbp(inverterPrice ?? 0)} inverter + install</strong>
            </div>
          )}
          <div className="fb-rule">
            <span>No band</span>
            <strong>OUTPUT <code>No matching band</code> → END</strong>
          </div>
          {noMatch && (
            <div className="fb-rule">
              <span>Try it</span>
              <strong>{noMatch.length} m × {noMatch.width} m = {noMatch.area} m² → no match</strong>
            </div>
          )}
          {extraFacts.map((f, i) => (
            <div className="fb-rule" key={i}>
              <span>{splitFact(f).label || 'Note'}</span>
              <strong><InlineText text={splitFact(f).value} /></strong>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function GenericKeyData({ scenario }: { scenario: any }) {
  const facts: string[] = scenario.exam?.key_facts || []
  const rows = facts.map(splitFact)
  if (!rows.length) return null
  return (
    <section className="fb-section" aria-label="Key data">
      <div className="fb-section-title"><Database size={13} /> Key data</div>
      <dl className="fb-key-grid">
        {rows.map((row, i) => {
          const chips = valueChips(row.value)
          return (
            <div className="fb-key-row" key={i}>
              {row.label && <dt>{row.label}</dt>}
              <dd>
                {chips ? (
                  <div className="fb-chips">
                    {chips.map((c, ci) => <span className="fb-chip" key={ci}><InlineText text={c} /></span>)}
                  </div>
                ) : (
                  <span className="fb-key-value"><InlineText text={row.value} /></span>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}

export default function FlowchartBrief({ scenario, onHint, reviewNote }: { scenario: any; onHint?: () => void; reviewNote?: string | null }) {
  const exam = scenario.exam || {}
  const tasks: FlowTask[] = exam.tasks || []
  const flowTask = tasks.find((t) => /flow\s*chart/i.test(t.label || '') || /flow\s*chart/i.test(t.prompt || '')) || null
  const isSolar = Boolean(scenario.params?.bands || scenario.params?.length || (scenario.bands?.length && scenario.bands[0]?.range))
  const checklist: string[] = scenario.checklist || []
  const context = exam.context || ''

  return (
    <div className="flowchart-brief">
      <FlowTaskCard task={flowTask} fallback={scenario.brief} minutes={scenario.minutes} />
      {context && <p className="fb-context"><InlineText text={context} /></p>}
      {isSolar ? <SolarKeyData scenario={scenario} /> : <GenericKeyData scenario={scenario} />}
      {checklist.length > 0 && (
        <section className="fb-section" aria-label="Flowchart plan">
          <div className="fb-section-title"><ListChecks size={13} /> Flowchart plan</div>
          <ol className="fb-plan">
            {checklist.map((item, i) => (
              <li key={i}><span className="fb-plan-num">{i + 1}</span><span>{item}</span></li>
            ))}
          </ol>
        </section>
      )}
      {reviewNote && <div className="fb-review-note">{reviewNote}</div>}
      {onHint && (
        <button type="button" className="fb-hint-btn" onClick={onHint}>
          <Lightbulb size={14} /> Give me a small hint
        </button>
      )}
    </div>
  )
}
