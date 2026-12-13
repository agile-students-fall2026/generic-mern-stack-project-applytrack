/*
 * /api/events: deadlines, interviews and follow-ups shown on the Upcoming screen.
 * Owner: Ryan (#74, #76)
 *
 * The data is in MongoDB; models/Event.js lists every field.
 */
import { Router } from 'express'
import { body } from 'express-validator'
import { Application, Event } from '../models/index.js'
import { httpError } from '../middleware/errors.js'
import { validate } from '../middleware/validate.js'
import { buildEventIcs } from '../utils/calendar.js'
import { ROUND_TYPE_LABELS } from '../utils/labels.js'

const router = Router()

const EDITABLE_FIELDS = [
  'applicationId',
  'type',
  'title',
  'date',
  'time',
  'notes',
  'roundType',
  'interviewer',
  'reminder',
]

// The choices the Add and Edit Event forms offer (EVENT_TYPES and REMINDER_OPTIONS in front-end/src/constants)
const EVENT_TYPES = ['deadline', 'interview', 'follow-up', 'other']
const REMINDER_OPTIONS = ['1-hour', '2-hours', '1-day', '2-days', '1-week']
// The round types an interview event can have (ROUND_TYPES in front-end/src/constants)
const ROUND_TYPES = Object.keys(ROUND_TYPE_LABELS)

// Title and date. In POST they're required; in PATCH they can be left out, but not changed to empty.
function titleAndDateRules({ required }) {
  const title = body('title', 'Title is required')
  const date = body('date', 'Date is required')
  return [
    (required ? title : title.optional()).isString().trim().notEmpty(),
    (required ? date : date.optional())
      .isString()
      .trim()
      .notEmpty()
      .bail() // only check the format once we know a date was sent
      .isDate({ format: 'YYYY-MM-DD', strictMode: true }) // a real day, so "2026-02-30" is refused
      .withMessage('Enter a valid date'),
  ]
}

// Checks for the optional fields of the Add and Edit Event forms.
// If a rule fails, the route answers 400 with its message and nothing is saved.
const OPTIONAL_FIELD_RULES = [
  body('type', 'Choose deadline, interview, follow-up or other').optional().isIn(EVENT_TYPES),
  body('time', 'Enter a valid time')
    .optional({ values: 'falsy' })
    .matches(/^([01]\d|2[0-3]):[0-5]\d$/), // "HH:mm"
  body('notes', 'Notes must be text').optional().isString(),
  // Interview details: round type and interviewer
  body('roundType', 'Choose a valid round type').optional({ values: 'falsy' }).isIn(ROUND_TYPES),
  body('interviewer', 'Interviewer must be text').optional().isString().trim(),
  // null when the event isn't linked to an application
  body('applicationId', 'Application id must be text').optional({ values: 'null' }).isString(),
  // Reminder: { enabled, before }
  body('reminder', 'Reminder must be { enabled, before }').optional().isObject(),
  body('reminder.enabled', 'Reminder on/off must be true or false').optional().isBoolean({ strict: true }),
  body('reminder.before', 'Choose a valid reminder time').optional().isIn(REMINDER_OPTIONS),
]

/** The values the reminder email depends on, to notice when one of them changes */
function reminderTiming(event) {
  return JSON.stringify([event.date, event.time, event.reminder?.enabled, event.reminder?.before])
}

/** The logged-in user's event with this id, or a 404 error when there isn't one */
async function findEvent(req) {
  const event = await Event.findOne({ _id: req.params.id, user: req.user.id })
  if (!event) throw httpError(404, 'Event not found')
  return event
}

/**
 * GET /api/events  (#76, front-end: getEvents)
 * Query: ?applicationId=app-1 for only one application's events
 * 200 -> array of events, soonest first (sort by date, then time)
 */
router.get('/', async (req, res) => {
  // ?applicationId=app-1 keeps only that application's events
  const { applicationId } = req.query
  const filter = { user: req.user.id }
  if (applicationId) filter.applicationId = applicationId

  //soonest first.
  const events = await Event.find(filter).sort({ date: 1, time: 1 })
  res.json(events)
})

/**
 * GET /api/events/:id  (#74, front-end: getEvent)
 * 200 -> the event. 404 not found.
 */
router.get('/:id', async (req, res) => {
  res.json(await findEvent(req))
})

/**
 * GET /api/events/:id/calendar.ics  (front-end: downloadEventCalendar)
 * The event as an .ics file that opens in Google Calendar, Apple Calendar and Outlook (utils/calendar.js).
 * 200 -> the file itself, as a download. 404 not found (also for another user's event).
 */
router.get('/:id/calendar.ics', async (req, res) => {
  const event = await findEvent(req)
  // The linked application gives the company and position (only this user's)
  const application = event.applicationId
    ? await Application.findOne({ _id: event.applicationId, user: req.user.id }).lean()
    : null

  // res.attachment() tells the browser to download the file with this name
  res.attachment(`applytrack-${event.id}.ics`)
  res.type('text/calendar').send(buildEventIcs(event, application))
})

/**
 * POST /api/events  (#74, front-end: createEvent)
 * Body: { applicationId, type, title, date, time, notes, roundType, interviewer, reminder }
 * 201 -> the new event. 400 a field fails its check (e.g. title missing, bad date or reminder time).
 */
router.post('/', validate(...titleAndDateRules({ required: true }), ...OPTIONAL_FIELD_RULES), async (req, res) => {
  const fields = req.body // already checked, and title and date trimmed, by the rules above

  // The new event, with a default for every field that was left out (same defaults as createEvent in mockApi.js)
  const event = await Event.create({
    user: req.user.id,
    applicationId: fields.applicationId || null,
    type: fields.type || 'deadline',
    title: fields.title,
    date: fields.date,
    time: fields.time || '',
    notes: fields.notes || '',
    roundType: fields.roundType || '',
    interviewer: fields.interviewer || '',
    reminder: fields.reminder || { enabled: false, before: '1-day' },
  })

  res.status(201).json(event)
})

/**
 * PATCH /api/events/:id  (#74, front-end: updateEvent)
 * Body: any of { applicationId, type, title, date, time, notes, roundType, interviewer, reminder }
 * 200 -> the updated event. 404 not found. 400 a field fails its check (same checks as create).
 */
router.patch('/:id', validate(...titleAndDateRules({ required: false }), ...OPTIONAL_FIELD_RULES), async (req, res) => {
  const event = await findEvent(req)
  const changes = req.body // already checked by the rules above
  const timingBefore = reminderTiming(event)

  // Only copy the fields the Edit form can change, so the id (or anything else) can't be changed by accident
  for (const field of EDITABLE_FIELDS) {
    if (changes[field] !== undefined) event[field] = changes[field]
  }

  // A new date, time or reminder gets its own reminder email (jobs/reminderJob.js), like the offer route
  if (reminderTiming(event) !== timingBefore) event.reminderSentAt = undefined

  await event.save()
  res.json(event)
})

/**
 * DELETE /api/events/:id  (#74, front-end: deleteEvent)
 * 200 -> { ok: true }. 404 not found.
 */
router.delete('/:id', async (req, res) => {
  const event = await findEvent(req)
  await event.deleteOne()
  res.json({ ok: true })
})

export default router
