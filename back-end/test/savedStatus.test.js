/*
 * Tests for saved jobs: the "saved" status and the apply-by deadline in routes/applications.js.
 * Owner: Bertin
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import app from '../app.js'
import { todayString } from '../utils/ids.js'
import { Application, Event } from '../models/index.js'
import { authHeader } from './helpers.js'

use(chaiHttp)

/** Creates a saved job with the given apply-by date and returns the response */
function createSavedJob(applyBy = '2027-01-15') {
  return request
    .execute(app)
    .post('/api/applications')
    .set(authHeader())
    .send({ company: 'Acme', position: 'Intern', status: 'saved', applyBy })
}

/** Sends PATCH /api/applications/:id with these changes */
function editApplication(id, changes) {
  return request.execute(app).patch(`/api/applications/${id}`).set(authHeader()).send(changes)
}

describe('Saved jobs and apply-by deadlines', () => {
  // A saved job hasn't been applied to, so it has no date applied
  it('creates a saved job with an apply-by date and no date applied', async () => {
    const res = await createSavedJob()
    expect(res).to.have.status(201)
    expect(res.body.status).to.equal('saved')
    expect(res.body.applyBy).to.equal('2027-01-15')
    expect(res.body.dateApplied).to.equal('')
  })

  // Other statuses still get today as the default date applied
  it('still uses today as the date applied for other statuses', async () => {
    const res = await request
      .execute(app)
      .post('/api/applications')
      .set(authHeader())
      .send({ company: 'Acme', position: 'Intern' })
    expect(res.body.dateApplied).to.equal(todayString())
  })

  // The apply-by date must be a real date
  it('responds 400 when the apply-by date is not a valid date', async () => {
    const res = await createSavedJob('next friday')
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal('Enter a valid apply-by date')
  })

  // The deadline shows up on the Upcoming page as an event
  it('creates a deadline event for the apply-by date', async () => {
    const res = await createSavedJob()
    const event = await Event.findById(res.body.applyByEventId)
    expect(event.type).to.equal('deadline')
    expect(event.title).to.equal('Apply to Acme')
    expect(event.date).to.equal('2027-01-15')
    expect(event.applicationId).to.equal(res.body.id)
    expect(event.reminder.enabled).to.equal(true)
  })

  // A saved job without an apply-by date doesn't need an event
  it('creates no event when there is no apply-by date', async () => {
    const res = await createSavedJob('')
    expect(res.body.applyByEventId).to.equal(null)
    expect(await Event.countDocuments({ applicationId: res.body.id })).to.equal(0)
  })

  // Changing the date moves the same event instead of making a new one
  it('moves the event when the apply-by date changes', async () => {
    const created = await createSavedJob()
    await editApplication(created.body.id, { applyBy: '2027-02-01' })
    const events = await Event.find({ applicationId: created.body.id })
    expect(events).to.have.length(1)
    expect(events[0].date).to.equal('2027-02-01')
  })

  // Removing the date removes the event
  it('removes the event when the apply-by date is cleared', async () => {
    const created = await createSavedJob()
    const res = await editApplication(created.body.id, { applyBy: '' })
    expect(res.body.applyByEventId).to.equal(null)
    expect(await Event.countDocuments({ applicationId: created.body.id })).to.equal(0)
  })

  // Applying to a saved job sets the date applied and the deadline is no longer needed
  it('sets the date applied and removes the event when the job moves to applied', async () => {
    const created = await createSavedJob()
    const res = await editApplication(created.body.id, { status: 'applied' })
    expect(res.body.status).to.equal('applied')
    expect(res.body.dateApplied).to.equal(todayString())
    expect(await Event.countDocuments({ applicationId: created.body.id })).to.equal(0)
  })

  // A date applied that the user typed is kept
  it('keeps the date applied that was sent with the status change', async () => {
    const created = await createSavedJob()
    const res = await editApplication(created.body.id, { status: 'applied', dateApplied: '2026-12-01' })
    expect(res.body.dateApplied).to.equal('2026-12-01')
  })

  // Deleting the saved job also deletes its deadline event
  it('deletes the event when the saved job is deleted', async () => {
    const created = await createSavedJob()
    await request.execute(app).delete(`/api/applications/${created.body.id}`).set(authHeader())
    expect(await Application.findById(created.body.id)).to.equal(null)
    expect(await Event.countDocuments({ applicationId: created.body.id })).to.equal(0)
  })

  // Saved jobs are counted by status, but not as applications sent
  it('leaves saved jobs out of total applied, active and response rate', async () => {
    const before = await request.execute(app).get('/api/statistics').set(authHeader())
    await createSavedJob()
    const after = await request.execute(app).get('/api/statistics').set(authHeader())
    expect(after.body.totalApplied).to.equal(before.body.totalApplied)
    expect(after.body.active).to.equal(before.body.active)
    expect(after.body.responseRate).to.equal(before.body.responseRate)
    expect(after.body.countByStatus.saved).to.equal(1)
  })
})
