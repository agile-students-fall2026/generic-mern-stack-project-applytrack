/*
 * Tests for the weekly summary emails job (jobs/weeklySummaryJob.js).
 * Owner: Estifanos
 * In the tests, emails go to nodemailer's fake sender, so nothing is really sent.
 */
import { expect } from 'chai'
import { sendWeeklySummaries } from '../jobs/weeklySummaryJob.js'
import { Event, User } from '../models/index.js'
import { DEMO_USER_ID } from './helpers.js'

// A fixed Monday morning after all the demo data, so only what these tests add is "coming up"
const NOW = new Date('2030-01-07T08:00')
const NEXT_MONDAY = new Date('2030-01-14T08:00')

const turnOn = () => User.updateOne({ _id: DEMO_USER_ID }, { 'notificationSettings.weeklySummary': true })

const addInterview = (id, date) =>
  Event.create({
    _id: id,
    user: DEMO_USER_ID,
    applicationId: 'app-1',
    type: 'interview',
    title: 'Stripe interview',
    date,
    time: '14:00',
  })

describe('weekly summary emails job', () => {
  it('emails users who turned it on, and remembers when', async () => {
    await turnOn()
    await addInterview('event-week', '2030-01-08')
    expect(await sendWeeklySummaries(NOW)).to.equal(1)
    expect((await User.findById(DEMO_USER_ID)).lastWeeklySummaryAt).to.deep.equal(NOW)
  })

  it('sends nothing to users who left it off', async () => {
    await addInterview('event-week', '2030-01-08')
    expect(await sendWeeklySummaries(NOW)).to.equal(0)
  })

  it('sends nothing when nothing is coming up', async () => {
    await turnOn()
    expect(await sendWeeklySummaries(NOW)).to.equal(0)
    expect((await User.findById(DEMO_USER_ID)).lastWeeklySummaryAt).to.equal(null)
  })

  it('sends at most one summary per week, even if the job runs again', async () => {
    await turnOn()
    await addInterview('event-week', '2030-01-08')
    await sendWeeklySummaries(NOW)
    expect(await sendWeeklySummaries(new Date('2030-01-07T09:00'))).to.equal(0)
  })

  it('sends again the next week', async () => {
    await turnOn()
    await addInterview('event-week', '2030-01-08')
    await addInterview('event-next-week', '2030-01-15')
    await sendWeeklySummaries(NOW)
    expect(await sendWeeklySummaries(NEXT_MONDAY)).to.equal(1)
  })
})
