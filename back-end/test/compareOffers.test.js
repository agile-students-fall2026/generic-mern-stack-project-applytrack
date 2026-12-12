/*
 * Tests for comparing offers: GET /api/applications/offers
 * Owner: Estifanos
 * Demo data: app-4 (Jane Street) and app-12 (Shopify) have pending offers; app-9 is archived.
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import app from '../app.js'
import { Application } from '../models/index.js'
import { authHeader } from './helpers.js'

use(chaiHttp)

const getOffers = (query = '', header = authHeader()) =>
  request.execute(app).get(`/api/applications/offers${query}`).set(header)

describe('GET /api/applications/offers', () => {
  it('returns only the applications that have an offer', async () => {
    const res = await getOffers()
    expect(res).to.have.status(200)
    expect(res.body.map((application) => application.id)).to.have.members(['app-4', 'app-12'])
    expect(res.body.every((application) => application.offer)).to.equal(true)
  })

  it('lists the soonest respond-by date first', async () => {
    const res = await getOffers()
    expect(res.body.map((application) => application.id)).to.deep.equal(['app-4', 'app-12'])
  })

  it('puts offers without a respond-by date last', async () => {
    await Application.updateOne({ _id: 'app-4' }, { 'offer.respondBy': '' })
    const res = await getOffers()
    expect(res.body.map((application) => application.id)).to.deep.equal(['app-12', 'app-4'])
  })

  it('leaves out archived applications and declined offers by default', async () => {
    await Application.updateOne({ _id: 'app-9' }, { offer: { baseSalary: '$1', decision: 'pending' } })
    await Application.updateOne({ _id: 'app-12' }, { 'offer.decision': 'declined' })
    const res = await getOffers()
    expect(res.body.map((application) => application.id)).to.deep.equal(['app-4'])
  })

  it('includes them with ?all=true', async () => {
    await Application.updateOne({ _id: 'app-9' }, { offer: { baseSalary: '$1', decision: 'pending' } })
    await Application.updateOne({ _id: 'app-12' }, { 'offer.decision': 'declined' })
    const res = await getOffers('?all=true')
    expect(res.body.map((application) => application.id)).to.have.members(['app-4', 'app-9', 'app-12'])
  })

  it("returns an empty list for an account with no offers, not someone else's", async () => {
    const signup = await request
      .execute(app)
      .post('/api/auth/signup')
      .send({ fullName: 'Sam Lee', email: 'sam.lee@example.com', password: 'password123' })
    const res = await getOffers('', { Authorization: `Bearer ${signup.body.token}` })
    expect(res).to.have.status(200)
    expect(res.body).to.deep.equal([])
  })

  it('responds 401 when not logged in', async () => {
    const res = await request.execute(app).get('/api/applications/offers')
    expect(res).to.have.status(401)
  })
})
