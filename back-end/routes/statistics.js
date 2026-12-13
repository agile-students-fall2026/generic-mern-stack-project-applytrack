/*
 * /api/statistics: the numbers on the Stats screen.
 * Owner: Ryan (#77)
 */
import { Router } from 'express'
import { Application } from '../models/index.js'
import { JOB_TYPE_LABELS } from '../utils/labels.js'
import { responseRateBySource } from '../utils/sourceStats.js'

const router = Router()

const FINAL_STATUSES = ['offer', 'rejected']

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** Turns a "YYYY-MM-DD" string into a time in ms, or null if it is missing or not a real date. */
function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const time = Date.parse(value) // "YYYY-MM-DD" is read as midnight UTC, so no daylight-saving surprises
  return Number.isNaN(time) ? null : time
}

/**
 * Days from dateApplied to the first status change after "applied", or null when it can't be worked out
 * (no date applied, no response in the status history yet, or dates in the wrong order).
 */
function daysToFirstResponse(application) {
  const applied = parseDate(application.dateApplied)
  const firstResponse = (application.statusHistory ?? []).find(
    (change) => !['saved', 'applied'].includes(change.status),
  )
  const responded = parseDate(firstResponse?.date)
  if (applied === null || responded === null || responded < applied) return null
  return (responded - applied) / MS_PER_DAY
}

/** Average days to the first response, rounded to one decimal, or null when no application has one. */
function averageDaysToFirstResponse(applications) {
  const days = applications.map(daysToFirstResponse).filter((value) => value !== null)
  if (days.length === 0) return null
  const average = days.reduce((sum, value) => sum + value, 0) / days.length
  return Math.round(average * 10) / 10
}

/** part / whole as a whole-number percent, or 0 when whole is 0. */
function percent(part, whole) {
  return whole ? Math.round((part / whole) * 100) : 0
}

/** True if the application has ever had one of these statuses, now or in its status history. */
function hasEverReached(application, statuses) {
  return (
    statuses.includes(application.status) ||
    (application.statusHistory ?? []).some((change) => statuses.includes(change.status))
  )
}

/**
 * How many applications made it to each stage, and the percent that moved on between stages.
 * Uses the status history, so an application that had an interview and was then rejected still counts as
 * interviewed. An offer doesn't always come after an interview, so:
 *   interviewToOffer: of the applications with an interview, the percent that also got an offer
 *   appliedToOffer:   the percent of all applications that got an offer, with or without an interview
 */
function stageConversion(applications) {
  const interviewed = applications.filter((application) => hasEverReached(application, ['interview']))
  const offered = applications.filter((application) => hasEverReached(application, ['offer']))
  const offeredAfterInterview = interviewed.filter((application) => hasEverReached(application, ['offer']))
  return {
    applied: applications.length,
    interview: interviewed.length,
    offer: offered.length,
    appliedToInterview: percent(interviewed.length, applications.length),
    interviewToOffer: percent(offeredAfterInterview.length, interviewed.length),
    appliedToOffer: percent(offered.length, applications.length),
  }
}

/** An application got a response once it moved past "applied". */
function hasResponse(application) {
  return application.status !== 'applied'
}

/**
 * Response rate for each job type, in the order of JOB_TYPE_LABELS, with a blank or unknown job type
 * counted as "other". Job types with no applications are left out.
 * e.g. { internship: { total: 9, responded: 8, responseRate: 89 }, other: { total: 1, ... } }
 */
function responseRateByJobType(applications) {
  const groups = {}
  for (const application of applications) {
    const jobType = Object.hasOwn(JOB_TYPE_LABELS, application.jobType) ? application.jobType : 'other'
    groups[jobType] ??= []
    groups[jobType].push(application)
  }

  const result = {}
  for (const jobType of [...Object.keys(JOB_TYPE_LABELS), 'other']) {
    const group = groups[jobType]
    if (!group) continue
    const responded = group.filter(hasResponse).length
    result[jobType] = { total: group.length, responded, responseRate: percent(responded, group.length) }
  }
  return result
}

/**
 * GET /api/statistics  (#77, front-end: getStatistics)
 * Counts the logged-in user's active (not archived) applications.
 * 200 -> { totalApplied, active, interviews, offers, rejections, responseRate, countByStatus,
 *          avgDaysToFirstResponse, conversion, responseRateByJobType, responseRateBySource }
 */
router.get('/', async (req, res) => {
  // Only this user's applications; archived ones are left out. Only the fields used below are loaded.
  const allApplications = await Application.find(
    { user: req.user.id, archived: false },
    'status dateApplied statusHistory jobType source',
  )

  // How many applications have each status, e.g. { saved: 1, applied: 5, interview: 2 }
  const countByStatus = {}
  for (const application of allApplications) {
    countByStatus[application.status] = (countByStatus[application.status] ?? 0) + 1
  }

  // Saved jobs haven't been applied to yet, so the numbers below leave them out
  const applications = allApplications.filter((application) => application.status !== 'saved')

  const responded = applications.filter(hasResponse).length

  res.json({
    totalApplied: applications.length,
    // Still in progress: not an offer and not rejected
    active: applications.filter((application) => !FINAL_STATUSES.includes(application.status)).length,
    // Applications at the interview stage right now (an offer doesn't always mean there was an interview)
    interviews: countByStatus.interview ?? 0,
    offers: countByStatus.offer ?? 0,
    rejections: countByStatus.rejected ?? 0,
    // Percent of applications that got a response, as a whole number
    responseRate: percent(responded, applications.length),
    countByStatus,
    // Average days from applying to the first status change after "applied"; null when there is none yet
    avgDaysToFirstResponse: averageDaysToFirstResponse(applications),
    // e.g. { applied: 10, interview: 5, offer: 2, appliedToInterview: 50, interviewToOffer: 40, appliedToOffer: 20 }
    conversion: stageConversion(applications),
    responseRateByJobType: responseRateByJobType(applications),
    // e.g. { linkedin: { total: 4, responded: 3, responseRate: 75 } } (#240, utils/sourceStats.js)
    responseRateBySource: responseRateBySource(applications),
  })
})

export default router
