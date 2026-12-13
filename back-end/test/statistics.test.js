/*
 * Tests for the Stats screen numbers: GET /api/statistics in routes/statistics.js.
 * Owner: Ryan (#77)
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import app from '../app.js'
import { Application } from '../models/index.js'
import { authHeader, DEMO_USER_ID } from './helpers.js'

use(chaiHttp)

/** A small application with only the fields the statistics use. */
function makeApplication(status, archived = false, user = DEMO_USER_ID) {
  return { user, company: 'Test Co', position: 'Intern', status, archived }
}

/**
 * An application that was applied to on dateApplied, then had these status changes.
 * e.g. makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-11']])
 */
function makeApplicationWithHistory(dateApplied, changes, fields = {}) {
  const statusHistory = [
    { status: 'applied', date: dateApplied },
    ...changes.map(([status, date]) => ({ status, date })),
  ]
  const status = statusHistory.at(-1).status
  return { ...makeApplication(status), dateApplied, statusHistory, ...fields }
}

/** Replace the demo user's applications in the database with these. */
async function setApplications(applications) {
  await Application.deleteMany({ user: DEMO_USER_ID })
  await Application.insertMany(applications)
}

/** GET /api/statistics as the demo user. */
function getStatistics() {
  return request.execute(app).get('/api/statistics').set(authHeader())
}

describe('GET /api/statistics (#77)', () => {
  it('responds 401 when not logged in', async () => {
    const res = await request.execute(app).get('/api/statistics')
    expect(res).to.have.status(401)
  })

  it('responds with every number the Stats screen needs', async () => {
    const res = await getStatistics()
    expect(res).to.have.status(200)
    expect(res.body).to.have.all.keys(
      'totalApplied',
      'active',
      'interviews',
      'offers',
      'rejections',
      'responseRate',
      'countByStatus',
      'avgDaysToFirstResponse',
      'conversion',
      'responseRateByJobType',
      'responseRateBySource',
    )
  })

  it('counts the starting data correctly', async () => {
    const res = await getStatistics()
    expect(res.body.totalApplied).to.equal(10)
    expect(res.body.active).to.equal(7)
    expect(res.body.interviews).to.equal(3)
    expect(res.body.offers).to.equal(2)
    expect(res.body.rejections).to.equal(1)
    expect(res.body.responseRate).to.equal(80)
  })

  it('counts each status', async () => {
    await setApplications([
      makeApplication('applied'),
      makeApplication('applied'),
      makeApplication('online-assessment'),
      makeApplication('recruiter-screen'),
      makeApplication('interview'),
      makeApplication('offer'),
      makeApplication('rejected'),
    ])
    const res = await getStatistics()
    expect(res.body.totalApplied).to.equal(7)
    expect(res.body.offers).to.equal(1)
    expect(res.body.rejections).to.equal(1)
    expect(res.body.countByStatus).to.deep.equal({
      applied: 2,
      'online-assessment': 1,
      'recruiter-screen': 1,
      interview: 1,
      offer: 1,
      rejected: 1,
    })
  })

  it('leaves archived applications out of every number', async () => {
    await setApplications([
      makeApplication('applied'),
      makeApplication('offer', true),
      makeApplication('rejected', true),
      makeApplication('interview', true),
    ])
    const res = await getStatistics()
    expect(res.body.totalApplied).to.equal(1)
    expect(res.body.offers).to.equal(0)
    expect(res.body.rejections).to.equal(0)
    expect(res.body.interviews).to.equal(0)
    expect(res.body.countByStatus).to.deep.equal({ applied: 1 })
  })

  it('counts offers and rejections as no longer active', async () => {
    await setApplications([
      makeApplication('applied'),
      makeApplication('interview'),
      makeApplication('offer'),
      makeApplication('rejected'),
    ])
    const res = await getStatistics()
    expect(res.body.active).to.equal(2)
  })

  it('counts only applications at the interview stage as interviews, not offers', async () => {
    await setApplications([makeApplication('interview'), makeApplication('offer'), makeApplication('applied')])
    const res = await getStatistics()
    expect(res.body.interviews).to.equal(1)
  })

  it('counts every status past "applied" as a response', async () => {
    await setApplications([
      makeApplication('applied'),
      makeApplication('online-assessment'),
      makeApplication('recruiter-screen'),
      makeApplication('rejected'),
    ])
    const res = await getStatistics()
    expect(res.body.responseRate).to.equal(75)
  })

  it('rounds the response rate to a whole number', async () => {
    await setApplications([makeApplication('applied'), makeApplication('applied'), makeApplication('interview')])
    const res = await getStatistics()
    expect(res.body.responseRate).to.equal(33) // 1 of 3 = 33.33...%
  })

  it("leaves out other users' applications", async () => {
    await setApplications([
      makeApplication('applied'),
      makeApplication('offer', false, 'user-someone-else'),
      makeApplication('rejected', false, 'user-someone-else'),
    ])
    const res = await getStatistics()
    expect(res.body.totalApplied).to.equal(1)
    expect(res.body.offers).to.equal(0)
    expect(res.body.rejections).to.equal(0)
    expect(res.body.countByStatus).to.deep.equal({ applied: 1 })
  })

  it('responds with zeros when there are no applications', async () => {
    await setApplications([])
    const res = await getStatistics()
    expect(res).to.have.status(200)
    expect(res.body).to.deep.equal({
      totalApplied: 0,
      active: 0,
      interviews: 0,
      offers: 0,
      rejections: 0,
      responseRate: 0,
      countByStatus: {},
      avgDaysToFirstResponse: null,
      conversion: {
        applied: 0,
        interview: 0,
        offer: 0,
        appliedToInterview: 0,
        interviewToOffer: 0,
        appliedToOffer: 0,
      },
      responseRateByJobType: {},
      responseRateBySource: {},
    })
  })

  it('updates after an application is archived', async () => {
    const before = await getStatistics()
    const application = await Application.findOne({ user: DEMO_USER_ID, archived: false })
    await request.execute(app).post(`/api/applications/${application.id}/archive`).set(authHeader())

    const after = await getStatistics()
    expect(after.body.totalApplied).to.equal(before.body.totalApplied - 1)
    expect(after.body.countByStatus[application.status] ?? 0).to.equal(
      before.body.countByStatus[application.status] - 1,
    )
  })

  describe('avgDaysToFirstResponse', () => {
    it('works out the starting data', async () => {
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(18) // 8 responses, 144 days in total
    })

    it('counts the days from applying to the first change after "applied"', async () => {
      await setApplications([
        makeApplicationWithHistory('2026-09-01', [['online-assessment', '2026-09-05']]), // 4 days
        makeApplicationWithHistory('2026-09-01', [
          ['rejected', '2026-09-11'], // 10 days; later changes are ignored
          ['interview', '2026-10-30'],
        ]),
      ])
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(7)
    })

    it('counts a response on the day of applying as 0 days', async () => {
      await setApplications([makeApplicationWithHistory('2026-09-01', [['rejected', '2026-09-01']])])
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(0)
    })

    it('rounds to one decimal', async () => {
      await setApplications([
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-02']]), // 1 day
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-02']]), // 1 day
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-03']]), // 2 days
      ])
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(1.3) // 4 / 3 = 1.33...
    })

    it('counts whole days across a daylight-saving change', async () => {
      await setApplications([makeApplicationWithHistory('2026-10-31', [['interview', '2026-11-02']])])
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(2)
    })

    it('is null when nothing has had a response yet', async () => {
      await setApplications([makeApplicationWithHistory('2026-09-01', []), makeApplication('applied')])
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(null)
    })

    it('skips applications with no status history', async () => {
      await setApplications([
        makeApplication('interview'), // moved on, but there's no history to say when
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-07']]), // 6 days
      ])
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(6)
    })

    it('skips applications with no or a broken date applied', async () => {
      await setApplications([
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-07']], { dateApplied: '' }),
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-07']], { dateApplied: 'not a date' }),
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-03']]), // 2 days
      ])
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(2)
    })

    it('skips responses dated before the date applied', async () => {
      await setApplications([
        makeApplicationWithHistory('2026-09-10', [['interview', '2026-09-01']]),
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-04']]), // 3 days
      ])
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(3)
    })

    it('leaves out archived applications', async () => {
      await setApplications([
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-30']], { archived: true }),
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-05']]), // 4 days
      ])
      const res = await getStatistics()
      expect(res.body.avgDaysToFirstResponse).to.equal(4)
    })
  })

  describe('conversion', () => {
    it('works out the starting data', async () => {
      const res = await getStatistics()
      expect(res.body.conversion).to.deep.equal({
        applied: 10,
        interview: 5,
        offer: 2,
        appliedToInterview: 50,
        interviewToOffer: 40,
        appliedToOffer: 20,
      })
    })

    it('counts the applications that reached each stage, and the percents between stages', async () => {
      await setApplications([
        makeApplicationWithHistory('2026-09-01', []),
        makeApplicationWithHistory('2026-09-01', [['online-assessment', '2026-09-03']]),
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-05']]),
        makeApplicationWithHistory('2026-09-01', [
          ['interview', '2026-09-05'],
          ['offer', '2026-09-20'],
        ]),
      ])
      const res = await getStatistics()
      expect(res.body.conversion).to.deep.equal({
        applied: 4,
        interview: 2,
        offer: 1,
        appliedToInterview: 50,
        interviewToOffer: 50,
        appliedToOffer: 25,
      })
    })

    it('counts an interview that was later rejected as interviewed', async () => {
      await setApplications([
        makeApplicationWithHistory('2026-09-01', [
          ['interview', '2026-09-05'],
          ['rejected', '2026-09-12'],
        ]),
        makeApplicationWithHistory('2026-09-01', [['rejected', '2026-09-05']]),
      ])
      const res = await getStatistics()
      expect(res.body.conversion.interview).to.equal(1)
      expect(res.body.conversion.appliedToInterview).to.equal(50)
    })

    it("doesn't count an offer with no interview as an interview", async () => {
      await setApplications([
        makeApplicationWithHistory('2026-09-01', [['offer', '2026-09-10']]), // offer straight after applying
        makeApplicationWithHistory('2026-09-01', [
          ['interview', '2026-09-05'],
          ['offer', '2026-09-20'],
        ]),
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-05']]),
        makeApplicationWithHistory('2026-09-01', []),
      ])
      const res = await getStatistics()
      expect(res.body.conversion).to.deep.equal({
        applied: 4,
        interview: 2,
        offer: 2,
        appliedToInterview: 50,
        interviewToOffer: 50, // only the offer that came after an interview
        appliedToOffer: 50, // both offers
      })
    })

    it('uses the current status for applications with no status history', async () => {
      await setApplications([makeApplication('applied'), makeApplication('interview'), makeApplication('offer')])
      const res = await getStatistics()
      expect(res.body.conversion).to.deep.equal({
        applied: 3,
        interview: 1,
        offer: 1,
        appliedToInterview: 33, // 1 of 3 = 33.33...%
        interviewToOffer: 0,
        appliedToOffer: 33,
      })
    })

    it('is 0% from interview to offer when there are no interviews yet', async () => {
      await setApplications([makeApplication('applied'), makeApplication('rejected')])
      const res = await getStatistics()
      expect(res.body.conversion).to.include({
        interview: 0,
        offer: 0,
        appliedToInterview: 0,
        interviewToOffer: 0,
        appliedToOffer: 0,
      })
    })

    it('leaves out saved and archived applications', async () => {
      await setApplications([
        makeApplication('saved'),
        makeApplication('offer', true),
        makeApplicationWithHistory('2026-09-01', [['interview', '2026-09-05']]),
        makeApplicationWithHistory('2026-09-01', []),
      ])
      const res = await getStatistics()
      expect(res.body.conversion).to.deep.equal({
        applied: 2,
        interview: 1,
        offer: 0,
        appliedToInterview: 50,
        interviewToOffer: 0,
        appliedToOffer: 0,
      })
    })
  })

  describe('responseRateByJobType', () => {
    /** An application with this status and job type. */
    function makeJob(status, jobType, archived = false) {
      return { ...makeApplication(status, archived), jobType }
    }

    it('works out the starting data', async () => {
      const res = await getStatistics()
      expect(res.body.responseRateByJobType).to.deep.equal({
        internship: { total: 9, responded: 8, responseRate: 89 },
        'full-time': { total: 1, responded: 0, responseRate: 0 },
      })
    })

    it('works out the response rate for each job type', async () => {
      await setApplications([
        makeJob('applied', 'internship'),
        makeJob('interview', 'internship'),
        makeJob('rejected', 'full-time'),
        makeJob('online-assessment', 'full-time'),
        makeJob('applied', 'part-time'),
      ])
      const res = await getStatistics()
      expect(res.body.responseRateByJobType).to.deep.equal({
        internship: { total: 2, responded: 1, responseRate: 50 },
        'full-time': { total: 2, responded: 2, responseRate: 100 },
        'part-time': { total: 1, responded: 0, responseRate: 0 },
      })
    })

    it('lists the job types in a fixed order, with "other" last', async () => {
      await setApplications([
        makeJob('applied', ''),
        makeJob('applied', 'part-time'),
        makeJob('applied', 'full-time'),
        makeJob('applied', 'internship'),
      ])
      const res = await getStatistics()
      expect(Object.keys(res.body.responseRateByJobType)).to.deep.equal([
        'internship',
        'full-time',
        'part-time',
        'other',
      ])
    })

    it('counts a blank or unknown job type as "other"', async () => {
      await setApplications([
        makeJob('interview', ''),
        makeJob('applied', 'contract'),
        makeJob('applied', 'toString'),
        makeApplication('offer'), // no job type at all
      ])
      const res = await getStatistics()
      expect(res.body.responseRateByJobType).to.deep.equal({
        other: { total: 4, responded: 2, responseRate: 50 },
      })
    })

    it('rounds to a whole number', async () => {
      await setApplications([
        makeJob('interview', 'internship'),
        makeJob('applied', 'internship'),
        makeJob('applied', 'internship'),
      ])
      const res = await getStatistics()
      expect(res.body.responseRateByJobType.internship.responseRate).to.equal(33) // 1 of 3 = 33.33...%
    })

    it('leaves out saved and archived applications', async () => {
      await setApplications([
        makeJob('saved', 'internship'),
        makeJob('offer', 'full-time', true),
        makeJob('interview', 'internship'),
      ])
      const res = await getStatistics()
      expect(res.body.responseRateByJobType).to.deep.equal({
        internship: { total: 1, responded: 1, responseRate: 100 },
      })
    })
  })
})
