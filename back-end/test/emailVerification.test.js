/*
 * Tests for verifying the email address (#245): the link sent at sign up, POST /api/auth/verify-email,
 * resending it, changing the email, and the reminder and weekly summary emails skipping unverified accounts.
 * In the tests, emails go to nodemailer's fake sender, so nothing is really sent.
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import app from '../app.js'
import { sendDueReminders } from '../jobs/reminderJob.js'
import { sendWeeklySummaries } from '../jobs/weeklySummaryJob.js'
import { EmailVerification, Event, User } from '../models/index.js'
import { sendVerificationEmail } from '../utils/emailVerification.js'
import { authHeader, DEMO_USER_ID } from './helpers.js'

use(chaiHttp)

const api = () => request.execute(app)
const tokenFrom = (verifyUrl) => new URL(verifyUrl).searchParams.get('token')

/** Signs up a new account and returns { user, header, token (from the emailed link) } */
async function signUp(email = 'sam@example.com') {
  const res = await api().post('/api/auth/signup').send({ fullName: 'Sam Lee', email, password: 'password123' })
  expect(res).to.have.status(201)
  return {
    user: res.body.user,
    header: { Authorization: `Bearer ${res.body.token}` },
    token: tokenFrom(res.body.verifyUrl),
  }
}

const verify = (token) => api().post('/api/auth/verify-email').send({ token })

describe('Email verification (#245)', () => {
  describe('sign up', () => {
    it('saves the new account as not verified and makes a link that works for 24 hours', async () => {
      const { user, token } = await signUp()
      expect(user.emailVerified).to.equal(false)
      expect((await User.findById(user.id)).emailVerified).to.equal(false)

      const link = await EmailVerification.findOne({ token })
      expect(link.user).to.equal(user.id)
      const hoursLeft = (link.expiresAt - Date.now()) / (60 * 60 * 1000)
      expect(hoursLeft).to.be.within(23.9, 24)
    })

    it('links to the Verify Email page of the front-end', async () => {
      const res = await api()
        .post('/api/auth/signup')
        .send({ fullName: 'Sam Lee', email: 'sam@example.com', password: 'password123' })
      expect(res.body.verifyUrl).to.match(/\/verify-email\?token=[0-9a-f]{64}$/)
    })

    it('the email has the link and explains it', async () => {
      const verifyUrl = 'http://localhost:5173/verify-email?token=abc'
      const result = await sendVerificationEmail({ fullName: 'Sam Lee', email: 'sam@example.com' }, verifyUrl)
      const email = JSON.parse(result.message)
      expect(email.to[0].address).to.equal('sam@example.com')
      expect(email.subject).to.equal('Confirm your ApplyTrack email')
      expect(email.text).to.contain(verifyUrl)
      expect(email.text).to.contain('24 hours')
    })

    it('still logs the new account in before it is verified', async () => {
      const { header } = await signUp()
      const res = await api().get('/api/applications').set(header)
      expect(res).to.have.status(200)
    })
  })

  describe('POST /api/auth/verify-email', () => {
    it('marks the account verified', async () => {
      const { user, token } = await signUp()
      const res = await verify(token)
      expect(res).to.have.status(200)
      expect(res.body).to.deep.equal({ ok: true })
      expect((await User.findById(user.id)).emailVerified).to.equal(true)
    })

    it('works only once', async () => {
      const { token } = await signUp()
      await verify(token)
      const again = await verify(token)
      expect(again).to.have.status(400)
      expect(again.body.error).to.include('invalid or has expired')
    })

    it('refuses an expired link and leaves the account unverified', async () => {
      const { user, token } = await signUp()
      await EmailVerification.updateMany({}, { expiresAt: new Date(Date.now() - 1000) })
      const res = await verify(token)
      expect(res).to.have.status(400)
      expect((await User.findById(user.id)).emailVerified).to.equal(false)
    })

    it('refuses a made-up link, an empty one and one that is not text', async () => {
      await signUp()
      for (const token of ['made-up-token', '', { $ne: null }, undefined]) {
        const res = await verify(token)
        expect(res, JSON.stringify(token)).to.have.status(400)
      }
    })

    it('works without being logged in, e.g. when the link is opened on another device', async () => {
      const { token } = await signUp()
      const res = await api().post('/api/auth/verify-email').send({ token }) // no Authorization header
      expect(res).to.have.status(200)
    })
  })

  describe('POST /api/users/me/verification-email (resend)', () => {
    it('sends a new link and the old one stops working', async () => {
      const { user, header, token: oldToken } = await signUp()
      const res = await api().post('/api/users/me/verification-email').set(header)
      expect(res).to.have.status(200)
      expect(res.body.ok).to.equal(true)
      const newToken = tokenFrom(res.body.verifyUrl)
      expect(newToken).to.not.equal(oldToken)

      expect(await verify(oldToken)).to.have.status(400)
      expect(await verify(newToken)).to.have.status(200)
      expect((await User.findById(user.id)).emailVerified).to.equal(true)
    })

    it('answers 400 when the email is already verified', async () => {
      const res = await api().post('/api/users/me/verification-email').set(authHeader())
      expect(res).to.have.status(400)
      expect(res.body.error).to.equal('Your email is already verified')
    })

    it('needs a login', async () => {
      const res = await api().post('/api/users/me/verification-email')
      expect(res).to.have.status(401)
    })
  })

  describe('existing accounts', () => {
    it('treats the demo account as verified', async () => {
      const res = await api().get('/api/users/me').set(authHeader())
      expect(res.body.emailVerified).to.equal(true)
    })

    it('treats an account saved before this feature (no emailVerified in the database) as verified', async () => {
      await User.collection.insertOne({
        _id: 'user-old',
        fullName: 'Old User',
        email: 'old@example.com',
        passwordHash: 'x',
      })
      expect((await User.findById('user-old')).emailVerified).to.equal(true)
    })
  })

  describe('changing the email address', () => {
    it('needs the new address verified, and sends it a link', async () => {
      const res = await api().patch('/api/users/me').set(authHeader()).send({ email: 'alex@new.example' })
      expect(res).to.have.status(200)
      expect(res.body.emailVerified).to.equal(false)
      expect(await EmailVerification.countDocuments({ user: DEMO_USER_ID })).to.equal(1)
    })

    it('keeps the account verified when the email stays the same (in any case) or is not sent', async () => {
      await api().patch('/api/users/me').set(authHeader()).send({ email: 'Alex.Morgan@University.example' })
      await api().patch('/api/users/me').set(authHeader()).send({ fullName: 'Alex M.' })
      expect((await User.findById(DEMO_USER_ID)).emailVerified).to.equal(true)
      expect(await EmailVerification.countDocuments()).to.equal(0)
    })
  })

  it('deleting the account also deletes its verification link', async () => {
    const { header } = await signUp()
    await api().delete('/api/users/me').set(header)
    expect(await EmailVerification.countDocuments()).to.equal(0)
  })

  describe('reminder and weekly summary emails', () => {
    const NOW = new Date('2030-01-07T09:00') // a Monday after all the demo data
    const unverify = () => User.updateOne({ _id: DEMO_USER_ID }, { emailVerified: false })

    // An interview at 10:00 reminded 1 day before (due at NOW), with the weekly summary turned on
    async function addDueInterview() {
      await User.updateOne({ _id: DEMO_USER_ID }, { 'notificationSettings.weeklySummary': true })
      await Event.create({
        _id: 'event-verify',
        user: DEMO_USER_ID,
        applicationId: 'app-1',
        type: 'interview',
        title: 'Stripe interview',
        date: '2030-01-07',
        time: '10:00',
        reminder: { enabled: true, before: '1-day' },
      })
    }

    it('are not sent to an unverified account', async () => {
      await addDueInterview()
      await unverify()
      expect(await sendDueReminders(NOW)).to.equal(0)
      expect(await sendWeeklySummaries(NOW)).to.equal(0)
    })

    it('are sent once the account is verified', async () => {
      await addDueInterview()
      await unverify()
      await sendDueReminders(NOW)
      await User.updateOne({ _id: DEMO_USER_ID }, { emailVerified: true })
      expect(await sendDueReminders(NOW)).to.equal(1)
      expect(await sendWeeklySummaries(NOW)).to.equal(1)
    })

    it('are sent to accounts saved before this feature', async () => {
      await addDueInterview()
      await User.collection.updateOne({ _id: DEMO_USER_ID }, { $unset: { emailVerified: '' } })
      expect(await sendDueReminders(NOW)).to.equal(1)
    })
  })
})
