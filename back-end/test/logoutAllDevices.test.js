/*
 * Tests for logging out of all devices (#235): POST /api/users/me/logout-all, and the password changes that
 * also end every other session.
 */
import { expect, use } from 'chai'
import chaiHttp, { request } from 'chai-http'
import jwt from 'jsonwebtoken'
import app from '../app.js'
import { PasswordReset, User } from '../models/index.js'
import { createToken, hashPassword } from '../utils/auth.js'
import { DEMO_USER_ID } from './helpers.js'

use(chaiHttp)

const api = () => request.execute(app)
const bearer = (token) => ({ Authorization: `Bearer ${token}` })

/** Logs in as the demo user, like a browser on a new device, and returns the token. */
async function logInDemo(password = 'password123') {
  const res = await api().post('/api/auth/login').send({ email: 'alex.morgan@university.example', password })
  expect(res).to.have.status(200)
  return res.body.token
}

/** True when the token still opens a private route. */
async function works(token) {
  const res = await api().get('/api/users/me').set(bearer(token))
  return res.status === 200
}

describe('POST /api/users/me/logout-all', () => {
  it('stops every token made before it, including the one that asked', async () => {
    const laptop = await logInDemo()
    const phone = await logInDemo()

    const res = await api().post('/api/users/me/logout-all').set(bearer(phone))
    expect(res).to.have.status(200)
    expect(res.body).to.deep.equal({ ok: true })

    expect(await works(laptop)).to.equal(false)
    expect(await works(phone)).to.equal(false)
  })

  it('answers 401 with the usual message for an old token', async () => {
    const old = await logInDemo()
    await api().post('/api/users/me/logout-all').set(bearer(old))
    const res = await api().get('/api/applications').set(bearer(old))
    expect(res).to.have.status(401)
    expect(res.body.error).to.equal('Please log in to continue')
  })

  it('lets the user log in again afterwards', async () => {
    const old = await logInDemo()
    await api().post('/api/users/me/logout-all').set(bearer(old))
    expect(await works(await logInDemo())).to.equal(true)
  })

  it('can be used again, and each time only the newest tokens work', async () => {
    const first = await logInDemo()
    await api().post('/api/users/me/logout-all').set(bearer(first))
    const second = await logInDemo()
    await api().post('/api/users/me/logout-all').set(bearer(second))
    const third = await logInDemo()

    expect(await works(second)).to.equal(false)
    expect(await works(third)).to.equal(true)
    expect((await User.findById(DEMO_USER_ID)).sessionVersion).to.equal(2)
  })

  it('does not log out other users', async () => {
    const other = await User.create({
      fullName: 'Sam Lee',
      email: 'sam@example.com',
      passwordHash: await hashPassword('password123'),
    })
    const otherToken = createToken(other)

    await api()
      .post('/api/users/me/logout-all')
      .set(bearer(await logInDemo()))
    expect(await works(otherToken)).to.equal(true)
  })

  it('needs a login', async () => {
    const res = await api().post('/api/users/me/logout-all')
    expect(res).to.have.status(401)
  })

  it('still accepts tokens made before this feature (no version counts as 0)', async () => {
    const secret = process.env.JWT_SECRET || 'development-only-secret'
    const oldStyle = jwt.sign({ userId: DEMO_USER_ID }, secret, { expiresIn: '7d', jwtid: 'old-token' })
    expect(await works(oldStyle)).to.equal(true)

    await api().post('/api/users/me/logout-all').set(bearer(oldStyle))
    expect(await works(oldStyle)).to.equal(false)
  })
})

describe('Changing the password logs out the other devices (#235)', () => {
  it('returns a new token for this device and stops the old ones', async () => {
    const laptop = await logInDemo()
    const phone = await logInDemo()

    const res = await api()
      .patch('/api/users/me/password')
      .set(bearer(phone))
      .send({ currentPassword: 'password123', newPassword: 'newpassword1' })
    expect(res).to.have.status(200)
    expect(res.body.ok).to.equal(true)
    expect(res.body.token).to.be.a('string')

    expect(await works(res.body.token)).to.equal(true) // this device stays logged in
    expect(await works(phone)).to.equal(false) // its old token is replaced
    expect(await works(laptop)).to.equal(false) // other devices are logged out
    expect(await works(await logInDemo('newpassword1'))).to.equal(true)
  })

  it('keeps every session when the current password is wrong', async () => {
    const laptop = await logInDemo()
    const res = await api()
      .patch('/api/users/me/password')
      .set(bearer(laptop))
      .send({ currentPassword: 'wrong-password', newPassword: 'newpassword1' })
    expect(res).to.have.status(400)
    expect(await works(laptop)).to.equal(true)
  })

  it('resetting a forgotten password logs out every device', async () => {
    const laptop = await logInDemo()
    await PasswordReset.create({ token: 'reset-abc', user: DEMO_USER_ID, expiresAt: new Date(Date.now() + 60_000) })

    const res = await api().post('/api/auth/reset-password').send({ token: 'reset-abc', newPassword: 'newpassword1' })
    expect(res).to.have.status(200)
    expect(await works(laptop)).to.equal(false)
    expect(await works(await logInDemo('newpassword1'))).to.equal(true)
  })
})
