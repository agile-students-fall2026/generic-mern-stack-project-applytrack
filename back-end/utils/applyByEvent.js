/*
 * The deadline event of a saved job (Saved status + apply-by date).
 * Used by routes/applications.js (create and edit) and routes/import.js (CSV import).
 * Owner: Bertin
 */
import { Event } from '../models/index.js'

/**
 * Keeps the deadline event of a saved job in step with its apply-by date.
 * Saved with an apply-by date: creates the event, or updates its title and date.
 * Otherwise (no date, or no longer saved): deletes the event.
 */
export async function syncApplyByEvent(application, user) {
  const event = application.applyByEventId
    ? await Event.findOne({ _id: application.applyByEventId, user: user.id })
    : null

  // No event needed: remove the old one, if there is one
  if (application.status !== 'saved' || !application.applyBy) {
    if (event) await event.deleteOne()
    if (application.applyByEventId) {
      application.applyByEventId = null
      await application.save()
    }
    return
  }

  // The event already exists: update it in case the company or date changed
  const title = `Apply to ${application.company}`
  if (event) {
    event.title = title
    event.date = application.applyBy
    await event.save()
    return
  }

  // Otherwise create it, with a reminder at the user's default time (e.g. 1 day before)
  const newEvent = await Event.create({
    user: user.id,
    applicationId: application.id,
    type: 'deadline',
    title,
    date: application.applyBy,
    reminder: { enabled: true, before: user.notificationSettings?.defaultReminder || '1-day' },
  })
  application.applyByEventId = newEvent.id
  await application.save()
}
