import { useState } from 'react'
import { api } from '../../api'
import { Button, Card, ConfirmDialog, SectionHeader, TextArea, TextField } from '../../components'
import { formatDate, todayString } from '../../utils/format'
import './ActivityLog.css'

// Same limit as the back-end
const MAX_LENGTH = 500

/**
 * Activity section of the Application Details page: a dated notes log (e.g. "Emailed the recruiter"),
 * newest first, where notes can be added, edited and deleted.
 * Owner: Bertin
 *
 * @param applicationId  the application the notes belong to
 * @param notes          the application's activity list, [{ id, text, date }]
 * @param onChange       called with the updated list after a note is added, edited or deleted
 *
 * @example
 * <ActivityLog applicationId={id} notes={application.activity} onChange={saveActivity} />
 */
export default function ActivityLog({ applicationId, notes, onChange }) {
  const [editing, setEditing] = useState(null) // null when the form is closed, 'new' when adding, or the note's id
  const [form, setForm] = useState({ text: '', date: '' }) // what's typed in the form
  const [submitted, setSubmitted] = useState(false) // true after the first tap on Save
  const [saving, setSaving] = useState(false) // true while the note is being saved
  const [deleteId, setDeleteId] = useState(null) // the note waiting for "Delete note?" to be confirmed
  const [deleting, setDeleting] = useState(false) // true while the note is being deleted
  const [error, setError] = useState('') // message shown if saving or deleting fails

  // Newest first. Notes on the same day show the one added last on top.
  const sortedNotes = [...notes].reverse().sort((a, b) => b.date.localeCompare(a.date))

  // The text is required and can't be longer than the back-end allows
  let textError = ''
  if (!form.text.trim()) textError = 'Note text is required'
  else if (form.text.length > MAX_LENGTH) textError = `A note can be at most ${MAX_LENGTH} characters`

  // Opens the form: empty with today's date for a new note, or filled in to edit a note
  function openForm(note) {
    setEditing(note ? note.id : 'new')
    setForm(note ? { text: note.text, date: note.date } : { text: '', date: todayString() })
    setSubmitted(false)
    setError('')
  }

  async function handleSave() {
    setSubmitted(true)
    if (textError) return

    setSaving(true)
    setError('')
    try {
      if (editing === 'new') {
        const note = await api.addActivityNote(applicationId, form)
        onChange([...notes, note])
      } else {
        const updated = await api.updateActivityNote(applicationId, editing, form)
        onChange(notes.map((note) => (note.id === editing ? updated : note)))
      }
      setEditing(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    setError('')
    try {
      await api.deleteActivityNote(applicationId, deleteId)
      onChange(notes.filter((note) => note.id !== deleteId))
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleting(false)
      setDeleteId(null)
    }
  }

  // The add/edit form, shown at the top for a new note or in place of the note being edited
  const noteForm = (
    <Card>
      <div className="activity-log__form">
        <TextArea
          label="Note"
          placeholder="e.g. Emailed the recruiter"
          rows={3}
          value={form.text}
          onChange={(text) => setForm({ ...form, text })}
          error={submitted ? textError : ''}
        />
        <TextField label="Date" type="date" value={form.date} onChange={(date) => setForm({ ...form, date })} />
        {error && (
          <p className="field__error" role="alert">
            {error}
          </p>
        )}
        <div className="activity-log__form-actions">
          <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
            Cancel
          </Button>
          <Button size="sm" loading={saving} onClick={handleSave}>
            {editing === 'new' ? 'Add note' : 'Save note'}
          </Button>
        </div>
      </div>
    </Card>
  )

  return (
    <section className="activity-log">
      {/* "+ Add note" is hidden while a note is being added or edited */}
      <SectionHeader
        title="Activity"
        actionLabel={editing ? undefined : '+ Add note'}
        onAction={() => openForm(null)}
      />

      {/* A failed delete shows its message here, since the form is closed */}
      {error && !editing && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}

      {editing === 'new' && noteForm}

      {sortedNotes.length === 0 && editing !== 'new' && (
        <Card>
          <p className="activity-log__empty">No activity yet. Add notes like "Emailed the recruiter".</p>
        </Card>
      )}

      {sortedNotes.map((note) =>
        note.id === editing ? (
          <div key={note.id}>{noteForm}</div>
        ) : (
          <Card key={note.id}>
            <div className="activity-log__note">
              <div className="activity-log__note-body">
                <p className="activity-log__date">{formatDate(note.date)}</p>
                <p className="activity-log__text">{note.text}</p>
              </div>
              <div className="activity-log__note-actions">
                <Button variant="ghost" size="sm" disabled={Boolean(editing)} onClick={() => openForm(note)}>
                  Edit
                </Button>
                <Button variant="danger" size="sm" disabled={Boolean(editing)} onClick={() => setDeleteId(note.id)}>
                  Delete
                </Button>
              </div>
            </div>
          </Card>
        ),
      )}

      {/* "Are you sure?" pop-up before deleting a note */}
      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete note?"
        message="This can't be undone."
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />
    </section>
  )
}
