import { useState } from 'react'
import { api } from '../../api'
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  ListRow,
  LoadingState,
  Page,
  ThemeToggle,
} from '../../components'
import { useApi } from '../../hooks/useApi'
import { useAuth } from '../../hooks/useAuth'
import './Profile.css'

/**
 * Profile screen: account summary, links to account settings, theme choice, log out and log out of all devices.
 * Issues: #36, #102, #11, #235 · Wireframe: ux-design/prototype/profile.png · Pop-up: log-out.png
 */
export default function Profile() {
  const { logOut, logOutAllDevices } = useAuth()
  const { data: user, loading, error, reload } = useApi(() => api.getCurrentUser(), [])
  const [confirmLogOut, setConfirmLogOut] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [confirmLogOutAll, setConfirmLogOutAll] = useState(false)
  const [logOutAllError, setLogOutAllError] = useState('')

  // After logging out, the app's route guard takes the user to the Welcome screen.
  async function handleLogOut() {
    setLoggingOut(true)
    await logOut()
  }

  // Ends every session, this one included; the route guard then takes the user to Log In (#235).
  async function handleLogOutAll() {
    setLoggingOut(true)
    setLogOutAllError('')
    try {
      await logOutAllDevices()
    } catch (err) {
      setLogOutAllError(err.message)
      setLoggingOut(false)
      setConfirmLogOutAll(false)
    }
  }

  return (
    <Page title="Profile">
      {loading && !user && <LoadingState />}
      {error && <ErrorState message={error.message} onRetry={reload} />}

      {user && (
        <>
          <Card className="profile__summary">
            <Avatar src={user.avatarUrl} alt={user.fullName} shape="circle" size={88} />
            <h2>{user.fullName}</h2>
            <p className="text-muted text-small">{user.email}</p>
          </Card>

          <section className="profile__section">
            <h2 className="section-label">Account</h2>
            <Card padding="none">
              <ListRow icon="pencil" title="Edit account" to="/profile/edit" />
              <ListRow icon="bell" title="Notification settings" to="/profile/notifications" />
              <ListRow icon="download" title="Import & export data" to="/profile/export" />
            </Card>
          </section>

          <section className="profile__section">
            <h2 className="section-label">Appearance</h2>
            <Card>
              <ThemeToggle variant="segmented" />
            </Card>
          </section>

          <Button variant="secondary" fullWidth icon="log-out" onClick={() => setConfirmLogOut(true)}>
            Log out
          </Button>
          <Button variant="ghost" fullWidth onClick={() => setConfirmLogOutAll(true)}>
            Log out of all devices
          </Button>
          {logOutAllError && (
            <p className="field__error" role="alert">
              {logOutAllError}
            </p>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmLogOut}
        title="Log out?"
        message="You'll need to log in again to see your applications."
        confirmLabel="Log out"
        loading={loggingOut}
        onConfirm={handleLogOut}
        onCancel={() => setConfirmLogOut(false)}
      />

      <ConfirmDialog
        open={confirmLogOutAll}
        title="Log out of all devices?"
        message="You'll be logged out everywhere you use ApplyTrack, including this device."
        confirmLabel="Log out all"
        loading={loggingOut}
        onConfirm={handleLogOutAll}
        onCancel={() => setConfirmLogOutAll(false)}
      />
    </Page>
  )
}
