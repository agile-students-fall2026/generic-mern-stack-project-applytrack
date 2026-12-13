/*
 * /api/statistics: the numbers on the Stats screen.
 * Owner: Ryan (#77)
 */
import { Router } from 'express'
import { Application } from '../models/index.js'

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

/**
 * GET /api/statistics  (#77, front-end: getStatistics)
 * Counts the logged-in user's active (not archived) applications.
 * 200 -> { totalApplied, active, interviews, offers, rejections, responseRate, countByStatus,
 *          avgDaysToFirstResponse }
 */
router.get('/', async (req, res) => {
  // Only this user's applications; archived ones are left out. Only the fields used below are loaded.
  const allApplications = await Application.find(
    { user: req.user.id, archived: false },
    'status dateApplied statusHistory',
  )

  // How many applications have each status, e.g. { saved: 1, applied: 5, interview: 2 }
  const countByStatus = {}
  for (const application of allApplications) {
    countByStatus[application.status] = (countByStatus[application.status] ?? 0) + 1
  }

  // Saved jobs haven't been applied to yet, so the numbers below leave them out
  const applications = allApplications.filter((application) => application.status !== 'saved')

  // An application got a response once it moved past "applied"
  const responded = applications.filter((application) => application.status !== 'applied').length

  res.json({
    totalApplied: applications.length,
    // Still in progress: not an offer and not rejected
    active: applications.filter((application) => !FINAL_STATUSES.includes(application.status)).length,
    // An offer means there was an interview, so offers count
    interviews: applications.filter((application) => ['interview', 'offer'].includes(application.status)).length,
    offers: countByStatus.offer ?? 0,
    rejections: countByStatus.rejected ?? 0,
    // Percent of applications that got a response, as a whole number
    responseRate: applications.length ? Math.round((responded / applications.length) * 100) : 0,
    countByStatus,
    // Average days from applying to the first status change after "applied"; null when there is none yet
    avgDaysToFirstResponse: averageDaysToFirstResponse(applications),
  })
})

export default router
