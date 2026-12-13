import { useState } from 'react'
import { api } from '../../api'
import { Button } from '../../components'
import { downloadFile } from '../../utils/files'

/**
 * "Add to calendar": downloads the saved event as an .ics file that opens in Google Calendar,
 * Apple Calendar or Outlook. Used on View Event (next to the time) and Edit Event (Reminder section).
 *
 * @param eventId    the event to download
 * @param className  class for the wrapper, for placing it on the page
 * @param fullWidth  make the button as wide as its container
 */
export default function AddToCalendarButton({ eventId, className = '', fullWidth = false }) {
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')

  async function handleClick() {
    if (downloading) return

    setDownloading(true)
    setError('')
    try {
      const file = await api.downloadEventCalendar(eventId)
      downloadFile(file.content, file.fileName, file.mimeType)
    } catch (err) {
      setError(err.message || 'Could not download the calendar file. Please try again.')
    } finally {
      setDownloading(false)
    }
  }

  // No loading={downloading}: the file comes back almost at once, so "Please wait…" would only flash.
  // handleClick still ignores clicks while a download is running.
  return (
    <div className={className}>
      <Button variant="secondary" size="sm" icon="calendar" fullWidth={fullWidth} onClick={handleClick}>
        Add to calendar
      </Button>

      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
