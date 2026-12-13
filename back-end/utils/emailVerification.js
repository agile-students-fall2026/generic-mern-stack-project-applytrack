/*
 * Email verification links (#245): made when someone signs up or changes their email, and emailed to them.
 * Owner: Kumneger
 */
import { randomBytes } from 'node:crypto'
import { EmailVerification } from '../models/index.js'
import { sendEmail } from './email.js'

const LINK_LIFETIME_MS = 24 * 60 * 60 * 1000 // verification links work for 24 hours

/** The email with the link. Returns nodemailer's result (in the tests, result.message is the email as JSON). */
export function sendVerificationEmail(user, verifyUrl) {
  return sendEmail({
    to: user.email,
    subject: 'Confirm your ApplyTrack email',
    text: [
      `Hi ${user.fullName},`,
      '',
      'Please confirm this is your email address, so your reminders and password reset links reach you:',
      verifyUrl,
      '',
      'The link works once, for 24 hours. If you did not create an ApplyTrack account, you can ignore this email.',
    ].join('\n'),
  })
}

/**
 * Makes a new verification link for the user (replacing any older one) and emails it.
 * Sending can fail (e.g. Gmail is down); that's logged, and the user can ask for a new link from Home.
 * Returns the link, so routes can include it in the response outside production, like the reset link.
 */
export async function sendVerificationLink(user) {
  const token = randomBytes(32).toString('hex')
  await EmailVerification.deleteMany({ user: user.id })
  await EmailVerification.create({ token, user: user.id, expiresAt: new Date(Date.now() + LINK_LIFETIME_MS) })

  const verifyUrl = `${process.env.FRONT_END_URL || 'http://localhost:5173'}/verify-email?token=${token}`
  try {
    await sendVerificationEmail(user, verifyUrl)
  } catch (error) {
    console.error(`Couldn't email the verification link to ${user.email}: ${error.message}`)
  }
  if (!['test', 'production'].includes(process.env.NODE_ENV)) {
    console.log(`Verification link for ${user.email}: ${verifyUrl}`)
  }
  return verifyUrl
}

/** Outside production, responses include the link, so it can be opened without checking an inbox. */
export function demoLink(verifyUrl) {
  return process.env.NODE_ENV === 'production' ? {} : { verifyUrl }
}
