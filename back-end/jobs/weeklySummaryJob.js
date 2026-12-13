/*
 * Emails the weekly summary to the users who turned it on in Notification Settings.
 * Owner: Estifanos
 *
 * server.js runs sendWeeklySummaries() every Monday at 8:00. After sending, lastWeeklySummaryAt is saved,
 * so a user never gets two summaries in the same week, even if the job runs again.
 */
import { Application, Event, User } from '../models/index.js'
import { sendEmail } from '../utils/email.js'
import { buildWeeklySummary } from '../utils/weeklySummary.js'

const SIX_DAYS_MS = 6 * 24 * 60 * 60 * 1000

/** Emails this week's summary to every user who turned it on. Returns how many emails were sent. */
export async function sendWeeklySummaries(now = new Date()) {
  let sent = 0

  // Only verified accounts (#245); $ne: false also matches accounts made before verification existed
  for (const user of await User.find({ 'notificationSettings.weeklySummary': true, emailVerified: { $ne: false } })) {
    // Already got this week's summary (sent less than 6 days ago): skip
    if (user.lastWeeklySummaryAt && now - user.lastWeeklySummaryAt < SIX_DAYS_MS) continue

    const [events, applications] = await Promise.all([
      Event.find({ user: user.id }),
      Application.find({ user: user.id }),
    ])
    const summary = buildWeeklySummary({ fullName: user.fullName, events, applications, now })
    if (!summary) continue // nothing coming up: no email

    await sendEmail({ to: user.email, subject: summary.subject, text: summary.text })
    user.lastWeeklySummaryAt = now
    await user.save()
    sent += 1
  }

  return sent
}
