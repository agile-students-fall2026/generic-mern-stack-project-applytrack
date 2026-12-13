/*
 * One-time move of the old interview rounds (application.interviewRounds) into interview events.
 *
 * Used by:
 *   npm run migrate:rounds -> scripts/migrateInterviewRounds.js, once on the team's Atlas database
 *   test/migrateInterviewRounds.test.js
 *
 * Unlike seeding, it deletes nothing else: it only adds interview events and then empties each
 * application's rounds list. Running it again does nothing, since the lists are empty by then.
 */
import { Application, Event } from '../models/index.js'
import { todayString } from '../utils/ids.js'
import { ROUND_TYPE_LABELS } from '../utils/labels.js'

/**
 * The interview event a round already has, or null. The old Interview Round page created one for each
 * round it saved, linked by roundId (or, for older ones, an interview with the same name and date).
 */
function findLinkedEvent(application, round) {
  return Event.findOne({
    user: application.user,
    applicationId: application._id,
    $or: [{ roundId: round._id }, { type: 'interview', title: round.name, date: round.date }],
  })
}

/** Fills in the round's details on an event that doesn't have them yet. */
function fillEmptyDetails(event, details) {
  for (const [field, value] of Object.entries(details)) {
    if (!event[field] && value) event[field] = value
  }
}

/**
 * Turns every application's interview rounds into interview events for the same user, then empties
 * the rounds list. A round that already has its interview event gets its details copied onto that
 * event instead of a second event. Returns how many of each were moved.
 */
export async function migrateInterviewRounds() {
  const counts = { applications: 0, rounds: 0, eventsCreated: 0, eventsUpdated: 0, roundsWithoutDate: 0 }
  const applications = await Application.find({ 'interviewRounds.0': { $exists: true } }).lean()

  for (const application of applications) {
    for (const round of application.interviewRounds) {
      const details = {
        roundType: ROUND_TYPE_LABELS[round.type] ? round.type : '',
        interviewer: round.interviewer || '',
        notes: round.notes || '',
      }

      const linked = await findLinkedEvent(application, round)
      if (linked) {
        fillEmptyDetails(linked, { ...details, roundId: round._id })
        await linked.save()
        counts.eventsUpdated++
      } else {
        // An event needs a date; a round saved without one goes on the application date (or today)
        if (!round.date) counts.roundsWithoutDate++
        await Event.create({
          user: application.user,
          applicationId: application._id,
          roundId: round._id,
          type: 'interview',
          title: round.name,
          date: round.date || application.dateApplied || todayString(),
          ...details,
        })
        counts.eventsCreated++
      }
      counts.rounds++
    }

    // Only after all its events are saved, so a run that stops half-way can just be run again
    await Application.updateOne({ _id: application._id }, { $set: { interviewRounds: [] } })
    counts.applications++
  }

  return counts
}
