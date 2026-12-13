/*
 * Tests for the one-time move of interview rounds into interview events (data/migrateInterviewRounds.js).
 */
import { expect } from 'chai'
import { migrateInterviewRounds } from '../data/migrateInterviewRounds.js'
import { Application, Event } from '../models/index.js'
import { DEMO_USER_ID } from './helpers.js'

/** Puts old-style interview rounds back on an application, like the ones still in Atlas. */
function addRounds(applicationId, rounds) {
  return Application.updateOne({ _id: applicationId }, { $set: { interviewRounds: rounds } })
}

// Datadog (app-2) has no interview events in the demo data, so nothing matches this round yet
const PHONE_SCREEN = {
  _id: 'round-1',
  name: 'Technical phone screen',
  type: 'technical',
  date: '2026-10-21',
  interviewer: 'Daniel Ortiz',
  notes: 'Two medium array questions.',
}

describe('migrateInterviewRounds', () => {
  it('turns each round into an interview event and empties the rounds list', async () => {
    await addRounds('app-2', [PHONE_SCREEN])
    const counts = await migrateInterviewRounds()

    expect(counts).to.include({ applications: 1, rounds: 1, eventsCreated: 1, eventsUpdated: 0 })
    const event = await Event.findOne({ applicationId: 'app-2', roundId: 'round-1' })
    expect(event.toJSON()).to.include({
      user: DEMO_USER_ID,
      type: 'interview',
      title: 'Technical phone screen',
      date: '2026-10-21',
      time: '',
      roundType: 'technical',
      interviewer: 'Daniel Ortiz',
      notes: 'Two medium array questions.',
    })
    expect(event.reminder.enabled).to.equal(false)
    expect((await Application.findById('app-2')).interviewRounds).to.have.length(0)
  })

  // Unlike npm run seed, nobody's other data is touched
  it('keeps the other events and application details', async () => {
    await addRounds('app-2', [PHONE_SCREEN])
    const eventsBefore = await Event.countDocuments()
    await migrateInterviewRounds()

    expect(await Event.countDocuments()).to.equal(eventsBefore + 1)
    expect(await Event.findById('event-1')).to.not.equal(null)
    const application = await Application.findById('app-2')
    expect(application.company).to.equal('Datadog')
    expect(application.statusHistory).to.have.length(2)
  })

  // Each event belongs to the same account as its application
  it("gives another user's rounds to that user", async () => {
    await Application.create({
      _id: 'app-other',
      user: 'user-other',
      company: 'Acme',
      position: 'Intern',
      interviewRounds: [{ ...PHONE_SCREEN, _id: 'round-a' }],
    })
    await migrateInterviewRounds()

    const event = await Event.findOne({ applicationId: 'app-other' })
    expect(event.user).to.equal('user-other')
  })

  // The old Interview Round page also created a linked event, so that event gets the details instead
  it("updates the round's existing event instead of adding a second one", async () => {
    await addRounds('app-2', [PHONE_SCREEN])
    await Event.create({
      _id: 'event-linked',
      user: DEMO_USER_ID,
      applicationId: 'app-2',
      roundId: 'round-1',
      type: 'interview',
      title: 'Phone screen',
      date: '2026-10-07',
      time: '15:00',
      notes: 'Kept as it is',
    })
    const eventsBefore = await Event.countDocuments()
    const counts = await migrateInterviewRounds()

    expect(counts).to.include({ eventsCreated: 0, eventsUpdated: 1 })
    expect(await Event.countDocuments()).to.equal(eventsBefore)
    const event = await Event.findById('event-linked')
    expect(event.toJSON()).to.include({
      title: 'Phone screen',
      time: '15:00',
      notes: 'Kept as it is',
      roundType: 'technical',
      interviewer: 'Daniel Ortiz',
    })
  })

  // Older linked events have no roundId, only the same name and date
  it('finds an existing event by the same name and date', async () => {
    await addRounds('app-2', [PHONE_SCREEN])
    await Event.create({
      _id: 'event-old',
      user: DEMO_USER_ID,
      applicationId: 'app-2',
      type: 'interview',
      title: 'Technical phone screen',
      date: '2026-10-21',
    })
    await migrateInterviewRounds()

    expect(await Event.countDocuments({ applicationId: 'app-2', title: 'Technical phone screen' })).to.equal(1)
    expect((await Event.findById('event-old')).roundId).to.equal('round-1')
  })

  it('adds nothing when run a second time', async () => {
    await addRounds('app-2', [PHONE_SCREEN])
    await migrateInterviewRounds()
    const eventsAfterFirstRun = await Event.countDocuments()

    const counts = await migrateInterviewRounds()
    expect(counts).to.include({ applications: 0, rounds: 0 })
    expect(await Event.countDocuments()).to.equal(eventsAfterFirstRun)
  })

  // Events need a date, so an undated round goes on the day the application was sent
  it('uses the application date for a round without a date', async () => {
    await addRounds('app-2', [{ _id: 'round-1', name: 'Coffee chat', type: 'unknown' }])
    const counts = await migrateInterviewRounds()

    expect(counts.roundsWithoutDate).to.equal(1)
    const event = await Event.findOne({ roundId: 'round-1' })
    const application = await Application.findById('app-2')
    expect(event.date).to.equal(application.dateApplied)
    expect(event.roundType).to.equal('') // not one of the round types the event form offers
  })
})
