/*
 * Builds the weekly summary email: what's coming up in the next 7 days.
 * Owner: Estifanos
 *
 * It only builds the email; jobs/weeklySummaryJob.js decides who gets it and sends it.
 * It takes a fixed `now`, so it's easy to test.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** A Date as "YYYY-MM-DD", in the server's time zone */
function toDateString(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** "2030-01-08" -> "Tue, Jan 8" */
function formatDay(dateText) {
  const [year, month, day] = dateText.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * The weekly summary for one user, or null when nothing is coming up in the next 7 days.
 * Returns { subject, text, items: [{ date, time, title }] }
 */
export function buildWeeklySummary({ fullName = '', events = [], applications = [], now = new Date() }) {
  const today = toDateString(now)
  const weekEnd = toDateString(new Date(now.getTime() + 7 * DAY_MS))
  const isThisWeek = (date) => Boolean(date) && date >= today && date < weekEnd

  const current = applications.filter((application) => !application.archived)
  const openOffer = (application) => application.offer && !['accepted', 'declined'].includes(application.offer.decision)

  // Events and offer respond-by dates in the next 7 days, soonest first
  const items = [
    ...events
      .filter((event) => isThisWeek(event.date))
      .map((event) => ({ date: event.date, time: event.time || '', title: event.title })),
    ...current
      .filter((application) => openOffer(application) && isThisWeek(application.offer.respondBy))
      .map((application) => ({
        date: application.offer.respondBy,
        time: '',
        title: `Respond to the ${application.company} offer`,
      })),
  ].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))

  if (items.length === 0) return null

  // Active = not archived and still in progress (offers and rejections are done), like the Stats page
  const active = current.filter((application) => !['offer', 'rejected'].includes(application.status)).length
  const weekAgo = toDateString(new Date(now.getTime() - 7 * DAY_MS))
  const appliedLastWeek = applications.filter(
    (application) => application.dateApplied >= weekAgo && application.dateApplied < today,
  ).length

  const lines = items.map((item) => `- ${formatDay(item.date)}${item.time ? ` at ${item.time}` : ''}: ${item.title}`)
  const text = [
    `Hi ${fullName},`,
    '',
    'Here is your week ahead on ApplyTrack:',
    '',
    ...lines,
    '',
    `You have ${active} active ${active === 1 ? 'application' : 'applications'}, and applied to ${appliedLastWeek} in the past week.`,
    '',
    'Open ApplyTrack to see the details.',
  ].join('\n')

  const count = `${items.length} ${items.length === 1 ? 'thing' : 'things'}`
  return { subject: `Your week ahead: ${count} coming up`, text, items }
}
