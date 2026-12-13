/*
 * Builds an .ics calendar file for one event, so it can be added to Google Calendar, Apple Calendar or Outlook.
 * The format is iCalendar (RFC 5545): lines end with CRLF and lines longer than 75 bytes are folded.
 *
 * Events store a local date and time with no time zone, so the times are written as "floating" times
 * (no Z at the end): the calendar shows them at that time in whatever time zone the user is in.
 */
import { ROUND_TYPE_LABELS } from './labels.js'

// Events only store a start time, so a timed event lasts this long in the calendar
const EVENT_LENGTH_MINUTES = 60

// The event's reminder choices (models/Event.js) as iCalendar alarm times before the event
const REMINDER_TRIGGERS = {
  '1-hour': '-PT1H',
  '2-hours': '-PT2H',
  '1-day': '-P1D',
  '2-days': '-P2D',
  '1-week': '-P1W',
}

/** Escapes text for a calendar value: backslashes, semicolons, commas and new lines */
function escapeText(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Splits a line longer than 75 bytes into several; each continued line starts with a space */
function foldLine(line) {
  const parts = []
  let current = ''
  for (const char of line) {
    if (Buffer.byteLength(current + char) > 75) {
      parts.push(current)
      current = ` ${char}`
    } else {
      current += char
    }
  }
  parts.push(current)
  return parts.join('\r\n')
}

/** "2026-11-03" and "10:00" as a Date, only used to add time and print it (UTC so nothing shifts) */
function toDate(date, time = '00:00') {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(Date.UTC(year, month - 1, day, hours, minutes))
}

/** A Date as "20261103" */
function formatDay(date) {
  return date.toISOString().slice(0, 10).replaceAll('-', '')
}

/** A Date as "20261103T100000" */
function formatDayAndTime(date) {
  return date.toISOString().slice(0, 19).replace(/[-:]/g, '')
}

/**
 * The .ics file for one event, as text.
 * @param event        the event (models/Event.js)
 * @param application  its application, for the company and position, or null
 * @param now          when the file was made (DTSTAMP), can be set in tests
 */
export function buildEventIcs(event, application, now = new Date()) {
  const isInterview = event.type === 'interview'
  const summary = application ? `${event.title} - ${application.company}` : event.title

  // With a time: from the start time for EVENT_LENGTH_MINUTES. Without one: an all-day event (the end day is
  // the day after, because DTEND is not included).
  const start = toDate(event.date, event.time || undefined)
  const timing = event.time
    ? [
        `DTSTART:${formatDayAndTime(start)}`,
        `DTEND:${formatDayAndTime(new Date(start.getTime() + EVENT_LENGTH_MINUTES * 60 * 1000))}`,
      ]
    : [`DTSTART;VALUE=DATE:${formatDay(start)}`, `DTEND;VALUE=DATE:${formatDay(new Date(start.getTime() + 86400000))}`]

  // The description: company, position and, for interviews, the round type and interviewer, then the notes
  const details = [
    application && `Company: ${application.company}`,
    application?.position && `Position: ${application.position}`,
    isInterview && event.roundType && `Round type: ${ROUND_TYPE_LABELS[event.roundType] ?? event.roundType}`,
    isInterview && event.interviewer && `Interviewer: ${event.interviewer}`,
  ].filter(Boolean)
  const description = [details.join('\n'), event.notes].filter(Boolean).join('\n\n')

  // The event's own reminder becomes a calendar alarm, so the calendar reminds the user too
  const trigger = event.reminder?.enabled && REMINDER_TRIGGERS[event.reminder.before]
  const alarm = trigger
    ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(summary)}`, `TRIGGER:${trigger}`, 'END:VALARM']
    : []

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ApplyTrack//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id}@applytrack`, // the same id each time, so downloading again updates the event
    `DTSTAMP:${formatDayAndTime(now)}Z`,
    ...timing,
    `SUMMARY:${escapeText(summary)}`,
    ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
    ...alarm,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
