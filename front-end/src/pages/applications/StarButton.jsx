import { useState } from 'react'
import { api } from '../../api'
import { Icon } from '../../components/Icon/Icon'
import './StarButton.css'

/**
 * Stars or unstars an application right away, without opening the edit form.
 * Used on the Dashboard cards and the application details page.
 *
 * @param application  the application (uses its id, company and starred)
 * @param onChange     called with the updated application once it's saved
 */
export function StarButton({ application, onChange }) {
  const [saving, setSaving] = useState(false)
  const starred = Boolean(application.starred)
  const label = starred ? `Unstar ${application.company}` : `Star ${application.company}`

  async function toggle() {
    setSaving(true)
    try {
      onChange?.(await api.toggleStar(application.id, !starred))
    } finally {
      setSaving(false)
    }
  }

  return (
    <button
      type="button"
      className={`star-button ${starred ? 'star-button--on' : ''}`}
      aria-label={label}
      aria-pressed={starred}
      title={label}
      onClick={toggle}
      disabled={saving}
    >
      <Icon name="star" size={22} />
    </button>
  )
}
