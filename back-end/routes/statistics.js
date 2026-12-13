/*
 * /api/statistics: the numbers on the Stats screen.
 * Owner: Ryan (#77)
 */
import { Router } from 'express'
import { Application } from '../models/index.js'
import { responseRateBySource } from '../utils/sourceStats.js'

const router = Router()

const FINAL_STATUSES = ['offer', 'rejected']

/**
 * GET /api/statistics  (#77, front-end: getStatistics)
 * Counts the logged-in user's active (not archived) applications.
 * 200 -> { totalApplied, active, interviews, offers, rejections, responseRate, countByStatus, responseRateBySource }
 */
router.get('/', async (req, res) => {
  // Only this user's applications; archived ones are left out. Only the status and source are needed.
  const allApplications = await Application.find({ user: req.user.id, archived: false }, 'status source')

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
    // e.g. { linkedin: { total: 4, responded: 3, responseRate: 75 } } (#240, utils/sourceStats.js)
    responseRateBySource: responseRateBySource(applications),
  })
})

export default router
