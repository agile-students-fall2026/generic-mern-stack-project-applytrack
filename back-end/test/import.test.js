/*
 * Tests for CSV import: POST /api/import in routes/import.js.
 * Owner: Bertin
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import app from '../app.js'
import { todayString } from '../utils/ids.js'
import { Application, Event } from '../models/index.js'
import { authHeader, DEMO_USER_ID } from './helpers.js'

use(chaiHttp)

/** Uploads this CSV text as a file and returns the response */
function importCsv(text, fileName = 'applications.csv', header = authHeader()) {
  return request.execute(app).post('/api/import').set(header).attach('file', Buffer.from(text), fileName)
}

/** Signs up a second account and returns the header that logs requests in as it */
async function otherAccountHeader() {
  const res = await request
    .execute(app)
    .post('/api/auth/signup')
    .send({ fullName: 'Sam Lee', email: 'sam.lee@example.com', password: 'password123' })
  return { Authorization: `Bearer ${res.body.token}` }
}

describe('POST /api/import', () => {
  // The basic case: every row becomes an application for the logged-in user
  it('imports each row and responds 201 with the count', async () => {
    const res = await importCsv('Company,Position,Status\nZeta Labs,Intern,Interview\nOrbit,Analyst,\n')
    expect(res).to.have.status(201)
    expect(res.body).to.deep.equal({ imported: 2, skipped: [] })

    const zeta = await Application.findOne({ user: DEMO_USER_ID, company: 'Zeta Labs' })
    expect(zeta.status).to.equal('interview')
    expect(zeta.dateApplied).to.equal(todayString()) // empty date applied defaults to today
    expect(zeta.statusHistory).to.have.length(1)
  })

  // A file made by the CSV export can be imported into another account
  it('imports a file made by the CSV export', async () => {
    const exported = await request.execute(app).get('/api/export?format=csv').set(authHeader()).buffer()
    const count = Number(exported.headers['x-export-count'])
    const res = await importCsv(exported.text, 'export.csv', await otherAccountHeader())
    expect(res).to.have.status(201)
    expect(res.body.imported).to.equal(count)
  })

  // Rows with problems are skipped and reported with their spreadsheet row number
  it('skips invalid rows and reports their row numbers', async () => {
    const res = await importCsv(
      'Company,Position,Date applied\nZeta Labs,Intern,\n,Analyst,\nOrbit,Analyst,12/1/2026\n',
    )
    expect(res).to.have.status(201)
    expect(res.body.imported).to.equal(1)
    expect(res.body.skipped).to.deep.equal([
      { row: 3, reason: 'Company is required' },
      { row: 4, reason: 'Date applied must look like 2026-12-01' },
    ])
  })

  // Applications the user already has, and repeats within the file, are skipped
  it('skips duplicates of existing applications and of earlier rows', async () => {
    const existing = await Application.findOne({ user: DEMO_USER_ID })
    const csv = `Company,Position\n${existing.company},${existing.position}\nZeta Labs,Intern\nzeta labs ,INTERN\n`
    const res = await importCsv(csv)
    expect(res.body.imported).to.equal(1)
    expect(res.body.skipped.map((item) => item.row)).to.deep.equal([2, 4])
  })

  // Saved jobs get their apply-by deadline event, like when added by hand
  it('creates the deadline event for a saved job with an apply-by date', async () => {
    await importCsv('Company,Position,Status,Apply by\nZeta Labs,Intern,Saved,2027-01-15\n')
    const zeta = await Application.findOne({ user: DEMO_USER_ID, company: 'Zeta Labs' })
    expect(zeta.dateApplied).to.equal('')
    const event = await Event.findById(zeta.applyByEventId)
    expect(event.title).to.equal('Apply to Zeta Labs')
    expect(event.date).to.equal('2027-01-15')
  })

  // Imported applications belong only to the account that imported them
  it('saves the applications only for the logged-in user', async () => {
    await importCsv('Company,Position\nZeta Labs,Intern\n', 'a.csv', await otherAccountHeader())
    expect(await Application.countDocuments({ user: DEMO_USER_ID, company: 'Zeta Labs' })).to.equal(0)
  })

  // The file needs the two required columns
  it('responds 400 when the Company or Position column is missing', async () => {
    const res = await importCsv('Company,Location\nZeta Labs,Paris\n')
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal('The file needs a Position column')
  })

  // A header with no rows under it
  it('responds 400 when the file has no applications', async () => {
    const res = await importCsv('Company,Position\n')
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal('The file has no applications in it')
  })

  // One upload can't create more than 500 applications
  it('responds 400 when the file has more than 500 rows', async () => {
    const rows = Array.from({ length: 501 }, (_, i) => `Company ${i},Intern`).join('\n')
    const res = await importCsv(`Company,Position\n${rows}\n`)
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal('A file can have at most 500 applications')
  })

  // Only .csv files are accepted
  it('responds 400 for a file that is not a .csv file', async () => {
    const res = await importCsv('Company,Position\nZeta Labs,Intern\n', 'applications.xlsx')
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal('Choose a .csv file')
  })

  // Text that isn't valid CSV, like a quote that's never closed
  it('responds 400 when the file is not valid CSV', async () => {
    const res = await importCsv('Company,Position\n"Zeta Labs,Intern\n')
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal("The file couldn't be read as CSV")
  })

  // Files over 1 MB are refused
  it('responds 400 when the file is bigger than 1 MB', async () => {
    const res = await importCsv('a'.repeat(1024 * 1024 + 1))
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal('The file must be 1 MB or smaller')
  })

  // Sending the request without a file
  it('responds 400 when no file is sent', async () => {
    const res = await request.execute(app).post('/api/import').set(authHeader())
    expect(res).to.have.status(400)
    expect(res.body.error).to.equal('Choose a .csv file')
  })

  // Like every private route, it needs a login
  it('responds 401 when not logged in', async () => {
    const res = await request.execute(app).post('/api/import')
    expect(res).to.have.status(401)
  })
})
