/*
 * Sends emails, used for the reminder emails (#75).
 * Owner: Estifanos
 *
 * EMAIL_USER is the address emails come from (the team Gmail).
 * - With SMTP_HOST, SMTP_USER and SMTP_PASS set, emails go through that SMTP relay (Brevo on the live server,
 *   because DigitalOcean blocks Gmail's ports). SMTP_PORT defaults to 2525.
 * - Otherwise, with EMAIL_PASS (a Gmail App Password), they go through Gmail directly.
 * - Otherwise, and always in the tests, emails are only built and never really sent,
 *   so the app still works without an email account.
 */
import nodemailer from 'nodemailer'

let transporter = null

// Give up after a few seconds instead of hanging, so a blocked connection never holds up a request
const TIMEOUTS = { connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 }

/** The connection used to send: an SMTP relay, Gmail, or a fake one that sends nothing (see above). */
function getTransporter() {
  if (transporter) return transporter
  const { EMAIL_USER, EMAIL_PASS, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, NODE_ENV } = process.env
  if (NODE_ENV === 'test') {
    transporter = nodemailer.createTransport({ jsonTransport: true })
  } else if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    const port = Number(SMTP_PORT) || 2525
    const auth = { user: SMTP_USER, pass: SMTP_PASS }
    transporter = nodemailer.createTransport({ host: SMTP_HOST, port, auth, ...TIMEOUTS })
  } else if (EMAIL_USER && EMAIL_PASS) {
    const auth = { user: EMAIL_USER, pass: EMAIL_PASS }
    transporter = nodemailer.createTransport({ service: 'gmail', auth, ...TIMEOUTS })
  } else {
    transporter = nodemailer.createTransport({ jsonTransport: true })
  }
  return transporter
}

/** Sends one email. Returns nodemailer's result (with the fake sender, result.message is the email as JSON). */
export async function sendEmail({ to, subject, text }) {
  const from = `ApplyTrack <${process.env.EMAIL_USER || 'reminders@applytrack.example'}>`
  return getTransporter().sendMail({ from, to, subject, text })
}
