import { useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import { Button, Card, EmptyState, LoadingState, Page } from '../../components'
import { useApi } from '../../hooks/useApi'
import { useAuth } from '../../hooks/useAuth'

// A link works only once, but React runs effects twice in development, so each token is sent only once
const attempts = new Map()
function verifyOnce(token) {
  if (!attempts.has(token)) attempts.set(token, api.verifyEmail({ token }))
  return attempts.get(token)
}

/**
 * Verify Email screen: opened from the link in the sign-up email (/verify-email?token=...).
 * Works whether or not the user is logged in on this device.
 * Issue: #245
 */
export default function VerifyEmail() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const { isLoggedIn } = useAuth()
  const { data, loading, error } = useApi(() => verifyOnce(token), [token])

  const next = isLoggedIn ? (
    <Button to="/home" replace>
      Go to Home
    </Button>
  ) : (
    <Button to="/login" replace>
      Log in
    </Button>
  )

  return (
    <Page title="Verify Email">
      {loading && !data && !error && <LoadingState message="Checking your link…" />}
      {data && (
        <Card>
          <EmptyState
            icon="check"
            title="Email verified"
            message="Thanks! Your reminders and password reset links will reach you."
            action={next}
          />
        </Card>
      )}
      {error && (
        <Card>
          <EmptyState icon="alert" title="This link didn't work" message={error.message} action={next} />
        </Card>
      )}
    </Page>
  )
}
