import { Check } from 'lucide-react'
import { useTheme } from '../theme'

function Desktop({ night }: { night?: boolean }) {
  return (
    <span className={'mini-desktop' + (night ? ' night' : '')} aria-hidden>
      <span className="mini-window">
        <span className="mini-sidebar"><i /><i /><i /></span>
        <span className="mini-page"><i /><i /><i /></span>
      </span>
    </span>
  )
}

export default function Appearance() {
  const { pref, setPref } = useTheme()
  return (
    <fieldset className="setup-appearance">
      <legend>Appearance</legend>
      <div>
        {(['light', 'dark', 'system'] as const).map(option => (
          <label key={option}>
            <input type="radio" name="appearance" value={option} checked={pref === option}
              onChange={() => setPref(option, false)} />
            <span className={'setup-preview ' + option}>
              {option !== 'dark' && <Desktop />}
              {option !== 'light' && <Desktop night />}
            </span>
            <span className="preview-label">{option[0].toUpperCase() + option.slice(1)}
              {pref === option && <span className="preview-choice"><Check size={11} strokeWidth={3.4} /></span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
