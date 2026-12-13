/*
 * Tests for GET /api/events/:id/calendar.ics in routes/events.js, and the file from utils/calendar.js.
 * Owner: Ryan
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import app from '../app.js'
import { Event } from '../models/index.js'
import { authHeader } from './helpers.js'

use(chaiHttp)

/** GET the .ics file for an event, as the demo user (or with the given header) */
function downloadIcs(id, header = authHeader()) {
  return request.execute(app).get(`/api/events/${id}/calendar.ics`).set(header)
}

/** The file's lines, with folded lines joined back together */
function icsLines(text) {
  return text.replace(/\r\n /g, '').split('\r\n')
}

/** Signs up a second account and returns the header that logs requests in as it */
async function otherAccountHeader() {
  const res = await request
    .execute(app)
    .post('/api/auth/signup')
    .send({ fullName: 'Sam Lee', email: 'sam.lee@example.com', password: 'password123' })
  return { Authorization: `Bearer ${res.body.token}` }
}

describe('GET /api/events/:id/calendar.ics', () => {
  it('responds 401 when not logged in', async () => {
    const res = await request.execute(app).get('/api/events/event-2/calendar.ics')
    expect(res).to.have.status(401)
  })

  // The browser downloads it as an .ics file, which calendar apps open
  it('sends a calendar file as a download', async () => {
    const res = await downloadIcs('event-2')
    expect(res).to.have.status(200)
    expect(res.headers['content-type']).to.match(/^text\/calendar/)
    expect(res.headers['content-disposition']).to.equal('attachment; filename=applytrack-event-2.ics')
  })

  // event-2 is the Stripe onsite interview (Final round with Daniel Ortiz) on Nov 3 at 10:00, 2-hour reminder
  it('includes the company, position, round, date, time and interviewer', async () => {
    const lines = icsLines((await downloadIcs('event-2')).text)
    expect(lines[0]).to.equal('BEGIN:VCALENDAR')
    expect(lines).to.include.members([
      'BEGIN:VEVENT',
      'UID:event-2@applytrack',
      'SUMMARY:Onsite interview - Stripe',
      'DTSTART:20261103T100000',
      'DTEND:20261103T110000',
      'DESCRIPTION:Company: Stripe\\nPosition: Software Engineering Intern\\nRound type: Final\\n' +
        'Interviewer: Daniel Ortiz\\n\\nThree back-to-back rounds.',
      'END:VEVENT',
      'END:VCALENDAR',
    ])
  })

  // The event's reminder becomes a calendar alarm, so the calendar reminds the user too
  it('adds an alarm for the reminder, and none when the reminder is off', async () => {
    const withReminder = icsLines((await downloadIcs('event-2')).text)
    expect(withReminder).to.include.members(['BEGIN:VALARM', 'TRIGGER:-PT2H', 'END:VALARM'])

    const reminderOff = icsLines((await downloadIcs('event-4')).text) // event-4 has its reminder off
    expect(reminderOff).to.not.include('BEGIN:VALARM')
  })

  // Without a time the event is all day; the end day is the day after, because it isn't included
  it('makes an all-day event when there is no time', async () => {
    await Event.updateOne({ _id: 'event-2' }, { time: '' })
    const lines = icsLines((await downloadIcs('event-2')).text)
    expect(lines).to.include.members(['DTSTART;VALUE=DATE:20261103', 'DTEND;VALUE=DATE:20261104'])
    expect(lines.some((line) => line.startsWith('DTSTART:'))).to.equal(false)
  })

  // An interview late at night ends on the next day
  it('ends on the next day for a late event', async () => {
    await Event.updateOne({ _id: 'event-2' }, { time: '23:30' })
    const lines = icsLines((await downloadIcs('event-2')).text)
    expect(lines).to.include.members(['DTSTART:20261103T233000', 'DTEND:20261104T003000'])
  })

  // An event with no application has just its title, and only interviews get the round details
  it('leaves out the company and round details when they do not apply', async () => {
    const res = await request.execute(app).post('/api/events').set(authHeader()).send({
      title: 'Career fair',
      type: 'other',
      date: '2026-12-01',
      roundType: 'final',
      interviewer: 'Ana Ruiz',
    })
    const lines = icsLines((await downloadIcs(res.body.id)).text)
    expect(lines).to.include('SUMMARY:Career fair')
    expect(lines.some((line) => line.startsWith('DESCRIPTION'))).to.equal(false)
  })

  // Commas, semicolons and new lines mean something in the file format, so they're escaped;
  // long lines are folded so no line is over 75 bytes
  it('escapes special characters and folds long lines', async () => {
    const notes = 'Bring: laptop, charger; ID\nAsk about the team. ' + 'Prepare system design questions. '.repeat(4)
    await Event.updateOne({ _id: 'event-2' }, { notes })
    const text = (await downloadIcs('event-2')).text

    const description = icsLines(text).find((line) => line.startsWith('DESCRIPTION:'))
    expect(description).to.include('Bring: laptop\\, charger\\; ID\\nAsk about the team.')
    for (const line of text.split('\r\n')) {
      expect(Buffer.byteLength(line)).to.be.at.most(75)
    }
    expect(text).to.not.match(/[^\r]\n/) // every line ends with CRLF
  })

  // Only the owner can download it; someone else's event looks the same as one that doesn't exist
  it("responds 404 for another user's event", async () => {
    const res = await downloadIcs('event-2', await otherAccountHeader())
    expect(res).to.have.status(404)
    expect(res.body.error).to.equal('Event not found')
  })

  it('responds 404 for an event that does not exist', async () => {
    const res = await downloadIcs('event-999')
    expect(res).to.have.status(404)
  })
})
