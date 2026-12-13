/*
 * Tests for the activity notes log: /api/applications/:id/activity in routes/applications.js.
 * Owner: Bertin
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import app from '../app.js'
import { todayString } from '../utils/ids.js'
import { Application } from '../models/index.js'
import { authHeader } from './helpers.js'

use(chaiHttp)

// app-1 is one of the demo user's applications loaded by data/seed.js before every test
const APP_ID = 'app-1'

/** Signs up a second account and returns the header that logs requests in as it */
async function otherAccountHeader() {
  const res = await request
    .execute(app)
    .post('/api/auth/signup')
    .send({ fullName: 'Sam Lee', email: 'sam.lee@example.com', password: 'password123' })
  return { Authorization: `Bearer ${res.body.token}` }
}

/** Adds a note to app-1 and returns the response */
function addNote(note, header = authHeader()) {
  return request.execute(app).post(`/api/applications/${APP_ID}/activity`).set(header).send(note)
}

describe('POST /api/applications/:id/activity', () => {
  // The basic case: the note is saved with a new id
  it('adds the note and responds 201 with it', async () => {
    const res = await addNote({ text: 'Emailed the recruiter', date: '2026-12-01' })
    expect(res).to.have.status(201)
    expect(res.body.id).to.match(/^note-/)
    expect(res.body.text).to.equal('Emailed the recruiter')
    expect(res.body.date).to.equal('2026-12-01')
  })

  // The note is really saved inside the application in MongoDB
  it('saves the note in the application', async () => {
    const res = await addNote({ text: 'Got a call back' })
    const application = await Application.findById(APP_ID)
    expect(application.activity.id(res.body.id).text).to.equal('Got a call back')
  })

  // Leaving out the date uses today
  it("uses today's date when no date is sent", async () => {
    const res = await addNote({ text: 'Sent a thank-you email' })
    expect(res.body.date).to.equal(todayString())
  })

  // Extra spaces around the text are removed
  it('trims the note text', async () => {
    const res = await addNote({ text: '   Phone screen booked   ' })
    expect(res.body.text).to.equal('Phone screen booked')
  })

  // A note needs some text
  it('responds 400 when the text is missing or empty', async () => {
    const missing = await addNote({ date: '2026-12-01' })
    const empty = await addNote({ text: '   ' })
    expect(missing).to.have.status(400)
    expect(empty).to.have.status(400)
    expect(empty.body.error).to.equal('Note text is required')
  })

  // Notes are meant to be short
  it('responds 400 when the text is longer than 500 characters', async () => {
    const res = await addNote({ text: 'a'.repeat(501) })
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal('A note can be at most 500 characters')
  })

  // The date must be a real date
  it('responds 400 when the date is not a valid date', async () => {
    const res = await addNote({ text: 'Emailed', date: 'yesterday' })
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal('Enter a valid note date')
  })

  // Someone else's application gets the same 404 as a missing one
  it("responds 404 for another user's application", async () => {
    const res = await addNote({ text: 'Emailed' }, await otherAccountHeader())
    expect(res).to.have.status(404)
  })
})

describe('PATCH /api/applications/:id/activity/:noteId', () => {
  // Changing the text and the date of a note
  it('updates the text and date of the note', async () => {
    const added = await addNote({ text: 'Emailed', date: '2026-12-01' })
    const res = await request
      .execute(app)
      .patch(`/api/applications/${APP_ID}/activity/${added.body.id}`)
      .set(authHeader())
      .send({ text: 'Emailed the recruiter again', date: '2026-12-03' })
    expect(res).to.have.status(200)
    expect(res.body.text).to.equal('Emailed the recruiter again')
    expect(res.body.date).to.equal('2026-12-03')
  })

  // Sending only the date keeps the text
  it('keeps the text when only the date is sent', async () => {
    const added = await addNote({ text: 'Emailed', date: '2026-12-01' })
    const res = await request
      .execute(app)
      .patch(`/api/applications/${APP_ID}/activity/${added.body.id}`)
      .set(authHeader())
      .send({ date: '2026-12-05' })
    expect(res.body.text).to.equal('Emailed')
    expect(res.body.date).to.equal('2026-12-05')
  })

  // The text can't be emptied when editing
  it('responds 400 when the text is changed to empty', async () => {
    const added = await addNote({ text: 'Emailed' })
    const res = await request
      .execute(app)
      .patch(`/api/applications/${APP_ID}/activity/${added.body.id}`)
      .set(authHeader())
      .send({ text: '' })
    expect(res).to.have.status(400)
  })

  // A note id that doesn't exist
  it('responds 404 when the note does not exist', async () => {
    const res = await request
      .execute(app)
      .patch(`/api/applications/${APP_ID}/activity/note-missing`)
      .set(authHeader())
      .send({ text: 'Emailed' })
    expect(res).to.have.status(404)
    expect(res.body.error).to.equal('Note not found')
  })
})

describe('DELETE /api/applications/:id/activity/:noteId', () => {
  // The note is removed from the application
  it('deletes the note', async () => {
    const added = await addNote({ text: 'Emailed' })
    const res = await request
      .execute(app)
      .delete(`/api/applications/${APP_ID}/activity/${added.body.id}`)
      .set(authHeader())
    expect(res).to.have.status(200)
    expect(res.body).to.deep.equal({ ok: true })
    const application = await Application.findById(APP_ID)
    expect(application.activity.id(added.body.id)).to.equal(null)
  })

  // Someone else can't delete my notes
  it("responds 404 for another user's application", async () => {
    const added = await addNote({ text: 'Emailed' })
    const res = await request
      .execute(app)
      .delete(`/api/applications/${APP_ID}/activity/${added.body.id}`)
      .set(await otherAccountHeader())
    expect(res).to.have.status(404)
  })
})

describe('Activity notes with archive and export', () => {
  // Archiving an application keeps its notes
  it('keeps the notes when the application is archived', async () => {
    await addNote({ text: 'Emailed' })
    const res = await request.execute(app).post(`/api/applications/${APP_ID}/archive`).set(authHeader())
    expect(res.body.archived).to.equal(true)
    expect(res.body.activity).to.have.length(1)
  })

  // The CSV export has an Activity column with every note
  it('includes the notes in the CSV export', async () => {
    await addNote({ text: 'Got a call back', date: '2026-12-05' })
    await addNote({ text: 'Emailed the recruiter', date: '2026-12-01' })
    const res = await request.execute(app).get('/api/export?format=csv').set(authHeader()).buffer()
    expect(res.text).to.contain('"Activity"')
    expect(res.text).to.contain('"2026-12-01: Emailed the recruiter\n2026-12-05: Got a call back"')
  })
})
