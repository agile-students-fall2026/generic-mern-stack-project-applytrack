/*
 * Tests for where each application came from (#240): the source field, its validation, the export and import,
 * and the response rate by source on the Statistics page.
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import app from '../app.js'
import { Application } from '../models/index.js'
import { buildCsv, buildPdf } from '../utils/exportFile.js'
import { parseCsv, rowToApplication } from '../utils/importFile.js'
import { responseRateBySource } from '../utils/sourceStats.js'
import { authHeader, DEMO_USER_ID } from './helpers.js'

use(chaiHttp)

const api = () => request.execute(app)

describe('Application source (#240)', () => {
  describe('POST /api/applications', () => {
    it('saves a valid source', async () => {
      const res = await api()
        .post('/api/applications')
        .set(authHeader())
        .send({ company: 'Zeta Labs', position: 'Intern', source: 'career-fair' })
      expect(res).to.have.status(201)
      expect(res.body.source).to.equal('career-fair')
      expect((await Application.findById(res.body.id)).source).to.equal('career-fair')
    })

    it('accepts every source on the list', async () => {
      for (const source of ['linkedin', 'handshake', 'company-website', 'referral', 'career-fair', 'other']) {
        const res = await api()
          .post('/api/applications')
          .set(authHeader())
          .send({ company: `Company ${source}`, position: 'Intern', source })
        expect(res, source).to.have.status(201)
      }
    })

    it('saves no source when it is left out or empty', async () => {
      const leftOut = await api().post('/api/applications').set(authHeader()).send({ company: 'A', position: 'B' })
      expect(leftOut.body.source).to.equal('')
      const empty = await api()
        .post('/api/applications')
        .set(authHeader())
        .send({ company: 'C', position: 'D', source: '' })
      expect(empty.body.source).to.equal('')
    })

    it('rejects a source that is not on the list, and saves nothing', async () => {
      const before = await Application.countDocuments()
      for (const source of ['Indeed', 'LinkedIn', 42, ['linkedin']]) {
        const res = await api()
          .post('/api/applications')
          .set(authHeader())
          .send({ company: 'Zeta Labs', position: 'Intern', source })
        expect(res, String(source)).to.have.status(400)
        expect(res.body.error).to.equal('Choose a valid source')
      }
      expect(await Application.countDocuments()).to.equal(before)
    })
  })

  describe('PATCH /api/applications/:id', () => {
    it('changes and clears the source', async () => {
      const changed = await api().patch('/api/applications/app-1').set(authHeader()).send({ source: 'referral' })
      expect(changed).to.have.status(200)
      expect(changed.body.source).to.equal('referral')

      const cleared = await api().patch('/api/applications/app-1').set(authHeader()).send({ source: '' })
      expect(cleared.body.source).to.equal('')
    })

    it('rejects an invalid source and keeps the old one', async () => {
      const res = await api().patch('/api/applications/app-1').set(authHeader()).send({ source: 'newspaper' })
      expect(res).to.have.status(400)
      expect((await Application.findById('app-1')).source).to.equal('linkedin')
    })
  })

  it('loads an application saved before sources existed as having no source', async () => {
    await Application.collection.insertOne({
      _id: 'app-old',
      user: DEMO_USER_ID,
      company: 'Old Co',
      position: 'Intern',
    })
    const res = await api().get('/api/applications/app-old').set(authHeader())
    expect(res).to.have.status(200)
    expect(res.body.source).to.equal('')
  })

  describe('export and import', () => {
    const stripe = {
      company: 'Stripe',
      position: 'Intern',
      status: 'interview',
      jobType: 'internship',
      source: 'linkedin',
    }

    it('adds a Source column to the CSV, empty when there is none', () => {
      const [header, withSource, without] = buildCsv([stripe, { ...stripe, source: '' }]).split('\r\n')
      expect(header).to.contain('"Job type","Source","Status"')
      expect(withSource).to.contain('"Internship","LinkedIn","Interview"')
      expect(without).to.contain('"Internship","","Interview"')
    })

    it('adds a Source line to the PDF only when there is one', () => {
      const pdf = (item) => buildPdf([item], '2026-12-13').toString('latin1')
      expect(pdf(stripe)).to.contain('Source: LinkedIn')
      expect(pdf({ ...stripe, source: '' })).to.not.contain('Source:')
    })

    it('imports the Source column back from an exported file', () => {
      const { rows } = parseCsv(buildCsv([{ ...stripe, source: 'company-website' }]))
      expect(rowToApplication(rows[0]).fields.source).to.equal('company-website')
    })

    it('accepts source names or values in any case, and an empty cell', () => {
      const row = (source) => ({ Company: 'Stripe', Position: 'Intern', Source: source })
      expect(rowToApplication(row('Career fair')).fields.source).to.equal('career-fair')
      expect(rowToApplication(row('LINKEDIN')).fields.source).to.equal('linkedin')
      expect(rowToApplication(row('')).fields.source).to.equal('')
      expect(rowToApplication({ Company: 'Stripe', Position: 'Intern' }).fields.source).to.equal('')
    })

    it('skips a row with an unknown source', () => {
      const row = { Company: 'Stripe', Position: 'Intern', Source: 'Newspaper' }
      expect(rowToApplication(row).error).to.equal('Unknown source "Newspaper"')
    })

    it('saves the source of imported rows', async () => {
      const res = await api()
        .post('/api/import')
        .set(authHeader())
        .attach('file', Buffer.from('Company,Position,Source\nZeta Labs,Intern,Referral\n'), 'a.csv')
      expect(res).to.have.status(201)
      expect((await Application.findOne({ company: 'Zeta Labs' })).source).to.equal('referral')
    })
  })

  describe('response rate by source', () => {
    it('counts applications and responses for each source, with no source as "none"', () => {
      const result = responseRateBySource([
        { source: 'linkedin', status: 'interview' },
        { source: 'linkedin', status: 'applied' },
        { source: 'linkedin', status: 'rejected' },
        { source: 'referral', status: 'offer' },
        { source: '', status: 'applied' },
        { status: 'applied' }, // saved before sources existed
      ])
      expect(result).to.deep.equal({
        linkedin: { total: 3, responded: 2, responseRate: 67 },
        referral: { total: 1, responded: 1, responseRate: 100 },
        none: { total: 2, responded: 0, responseRate: 0 },
      })
      expect(Object.keys(result)).to.deep.equal(['linkedin', 'referral', 'none']) // list order, none last
    })

    it('returns nothing for an account with no applications', () => {
      expect(responseRateBySource([])).to.deep.equal({})
    })

    it('is part of GET /api/statistics, leaving out saved and archived applications', async () => {
      await Application.updateMany({ user: DEMO_USER_ID }, { archived: true })
      const add = (fields) =>
        api()
          .post('/api/applications')
          .set(authHeader())
          .send({ company: `Co ${Math.random()}`, position: 'Intern', ...fields })
      await add({ source: 'handshake', status: 'interview' })
      await add({ source: 'handshake' })
      await add({ source: 'handshake', status: 'saved' }) // not applied yet: left out

      const res = await api().get('/api/statistics').set(authHeader())
      expect(res).to.have.status(200)
      expect(res.body.responseRateBySource).to.deep.equal({ handshake: { total: 2, responded: 1, responseRate: 50 } })
    })

    it('works with the demo data', async () => {
      const res = await api().get('/api/statistics').set(authHeader())
      const bySource = res.body.responseRateBySource
      const total = Object.values(bySource).reduce((sum, group) => sum + group.total, 0)
      expect(total).to.equal(res.body.totalApplied)
      expect(bySource).to.have.property('linkedin')
    })
  })
})
