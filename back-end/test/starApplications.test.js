/*
 * Tests for starring applications: PATCH /api/applications/:id/star
 * Owner: Estifanos
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import app from '../app.js'
import { authHeader } from './helpers.js'
import { buildCsv } from '../utils/exportFile.js'

use(chaiHttp)

const star = (id, body, header = authHeader()) =>
  request.execute(app).patch(`/api/applications/${id}/star`).set(header).send(body)

describe('PATCH /api/applications/:id/star', () => {
  it('starts every application as not starred', async () => {
    const res = await request.execute(app).get('/api/applications/app-1').set(authHeader())
    expect(res.body.starred).to.equal(false)
  })

  it('stars an application and saves it', async () => {
    const res = await star('app-1', { starred: true })
    expect(res).to.have.status(200)
    expect(res.body.starred).to.equal(true)

    const saved = await request.execute(app).get('/api/applications/app-1').set(authHeader())
    expect(saved.body.starred).to.equal(true)
  })

  it('unstars an application', async () => {
    await star('app-1', { starred: true })
    const res = await star('app-1', { starred: false })
    expect(res.body.starred).to.equal(false)
  })

  it('only changes starred, leaving every other field the same', async () => {
    const { body: before } = await request.execute(app).get('/api/applications/app-1').set(authHeader())
    const { body: after } = await star('app-1', { starred: true })
    const { updatedAt: _before, starred: _s1, ...beforeFields } = before
    const { updatedAt: _after, starred: _s2, ...afterFields } = after
    expect(afterFields).to.deep.equal(beforeFields)
  })

  it('keeps the star when the application is archived and restored', async () => {
    await star('app-1', { starred: true })
    await request.execute(app).post('/api/applications/app-1/archive').set(authHeader())
    const res = await request.execute(app).post('/api/applications/app-1/unarchive').set(authHeader())
    expect(res.body.starred).to.equal(true)
  })

  it('responds 400 when starred is not true or false', async () => {
    for (const body of [{ starred: 'yes' }, { starred: 1 }, {}]) {
      const res = await star('app-1', body)
      expect(res).to.have.status(400)
      expect(res.body.error).to.equal('Starred must be true or false')
    }
  })

  it('responds 404 for an application that does not exist', async () => {
    const res = await star('app-999', { starred: true })
    expect(res).to.have.status(404)
  })

  it("responds 404 for another account's application, and doesn't change it", async () => {
    const signup = await request
      .execute(app)
      .post('/api/auth/signup')
      .send({ fullName: 'Sam Lee', email: 'sam.lee@example.com', password: 'password123' })
    const res = await star('app-1', { starred: true }, { Authorization: `Bearer ${signup.body.token}` })
    expect(res).to.have.status(404)

    const own = await request.execute(app).get('/api/applications/app-1').set(authHeader())
    expect(own.body.starred).to.equal(false)
  })

  it('responds 401 when not logged in', async () => {
    const res = await request.execute(app).patch('/api/applications/app-1/star').send({ starred: true })
    expect(res).to.have.status(401)
  })
})

describe('Starred in the CSV export', () => {
  it('adds a Starred column with Yes or No', () => {
    const lines = buildCsv([
      { company: 'Stripe', position: 'Intern', starred: true },
      { company: 'Figma', position: 'Intern' },
    ]).split('\r\n')
    const column = lines[0].split(',').indexOf('"Starred"')
    expect(column).to.be.above(-1)
    expect(lines[1].split(',')[column]).to.equal('"Yes"')
    expect(lines[2].split(',')[column]).to.equal('"No"')
  })
})
