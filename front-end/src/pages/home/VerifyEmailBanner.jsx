import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { Button, Card } from '../../components'

/**
 * Shown on Home until the user opens the link we emailed them, with a button to send a new one (#245).
 * Owner: Kumneger
 */
export default function VerifyEmailBanner({ email }) {
  const navigate = useNavigate()
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [demoPath, setDemoPath] = useState('')

  async function resend() {
    setSending(true)
    setError('')
    try {
      const { verifyUrl } = await api.resendVerificationEmail()
      // Outside production the server also sends the link, so it can be opened without an inbox (like Forgot Password)
      if (verifyUrl) {
        const url = new URL(verifyUrl)
        setDemoPath(url.pathname + url.search)
      }
      setSent(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <Card className="verify-banner" role="status">
      <p className="verify-banner__title">Confirm your email</p>
      <p className="text-muted text-small">
        {sent
          ? `We sent a new link to ${email}. It works for 24 hours.`
          : `Open the link we sent to ${email}, so your reminders and password reset links reach you.`}
      </p>
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
      <div className="verify-banner__actions">
        <Button variant="secondary" size="sm" loading={sending} onClick={resend}>
          Resend link
        </Button>
        {demoPath && (
          <Button variant="ghost" size="sm" onClick={() => navigate(demoPath)}>
            Open link (demo)
          </Button>
        )}
      </div>
    </Card>
  )
}
