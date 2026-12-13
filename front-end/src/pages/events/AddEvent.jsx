import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import { Button, ErrorState, LoadingState, Page, SuccessDialog } from '../../components'
import { EVENT_TYPES } from '../../constants'
import { useApi } from '../../hooks/useApi'
import { hasNoErrors, validateRequired } from '../../utils/validation'
import EventForm from './EventForm'
import './EditEvent.css'

// The Notification Settings switch that turns on reminders for each event type ("other" has none)
const REMINDER_SETTING_FOR_TYPE = {
  deadline: 'deadlineReminders',
  interview: 'interviewReminders',
  'follow-up': 'followUpReminders',
}

export default function AddEvent() {
  const [searchParams] = useSearchParams()
  const {
    data: applications,
    loading,
    error,
    reload,
  } = useApi(() => api.getApplications({ includeArchived: true }), [])

  if (loading && !applications) {
    return (
      <Page title="Add Event" back>
        <LoadingState />
      </Page>
    )
  }

  if (error) {
    return (
      <Page title="Add Event" back>
        <ErrorState message={error.message} onRetry={reload} />
      </Page>
    )
  }

  const requestedApplicationId = searchParams.get('applicationId') || ''
  const initialApplicationId = applications?.some((application) => application.id === requestedApplicationId)
    ? requestedApplicationId
    : ''

  // ?type=interview starts the form as an interview (from "+ Add round" on Application Details)
  const requestedType = searchParams.get('type')
  const initialType = EVENT_TYPES.some((option) => option.value === requestedType) ? requestedType : 'follow-up'

  return (
    <AddEventForm
      applications={applications || []}
      initialApplicationId={initialApplicationId}
      initialType={initialType}
    />
  )
}

function AddEventForm({ applications, initialApplicationId, initialType }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    applicationId: String(initialApplicationId),
    title: '',
    type: initialType,
    date: '',
    time: '',
    reminderEnabled: false,
    reminderBefore: '2-hours',
    notes: '',
    roundType: 'technical',
    interviewer: '',
  })
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [savedEventId, setSavedEventId] = useState('')

  // Start the reminder from Notification Settings (#75): on for the event types the user wants reminders
  // for, at their default time. The user can still change it; only an untouched reminder is set here.
  useEffect(() => {
    let cancelled = false
    api
      .getNotificationSettings()
      .then((settings) => {
        if (cancelled) return
        setForm((current) => {
          if (current.reminderEnabled || current.reminderBefore !== '2-hours') return current // already changed
          return {
            ...current,
            reminderEnabled: settings[REMINDER_SETTING_FOR_TYPE[current.type]] ?? false,
            reminderBefore: settings.defaultReminder || current.reminderBefore,
          }
        })
      })
      .catch(() => {}) // without the settings, the form keeps its usual defaults
    return () => {
      cancelled = true
    }
  }, [])

  const errors = {
    title: validateRequired(form.title, 'Title'),
    date: validateRequired(form.date, 'Date'),
  }
  const shownErrors = submitted ? errors : {}

  function handleFormChange(next) {
    setForm(next)
    setSaveError('')
  }

  async function handleSave() {
    if (saving) return

    setSubmitted(true)
    if (!hasNoErrors(errors)) return

    setSaving(true)
    setSaveError('')

    try {
      const created = await api.createEvent({
        applicationId: form.applicationId || null,
        title: form.title.trim(),
        type: form.type,
        date: form.date,
        time: form.time,
        startTime: form.time,
        reminder: {
          enabled: form.reminderEnabled,
          before: form.reminderBefore,
        },
        notes: form.notes.trim(),
        // Interview details are only saved for interviews
        roundType: form.type === 'interview' ? form.roundType : '',
        interviewer: form.type === 'interview' ? form.interviewer.trim() : '',
      })

      setSavedEventId(created.id)
      setSaved(true)
    } catch (err) {
      setSaveError(err.message || 'Could not save event. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Page
      title="Add Event"
      back
      footer={
        <Button fullWidth loading={saving} onClick={handleSave}>
          Save event
        </Button>
      }
    >
      <div className="edit-event-page">
        <EventForm form={form} onChange={handleFormChange} errors={shownErrors} applications={applications} />

        {saveError && (
          <p className="edit-event__error" role="alert">
            {saveError}
          </p>
        )}
      </div>

      <SuccessDialog
        open={saved}
        title="Event saved"
        message="Your event has been added."
        onDone={() => navigate(savedEventId ? `/events/${savedEventId}` : '/upcoming', { replace: true })}
      />
    </Page>
  )
}
