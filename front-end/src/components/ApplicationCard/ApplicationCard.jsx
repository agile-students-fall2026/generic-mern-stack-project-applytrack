import { applicationDateText, formatShortDate, isPast } from '../../utils/format'
import { Avatar } from '../Avatar/Avatar'
import { Card } from '../Card/Card'
import { StatusBadge } from '../StatusBadge/StatusBadge'
import './ApplicationCard.css'

/**
 * One application in a list: logo, company, position, date applied and status, plus the offer's respond-by
 * date while an offer is waiting for an answer (red once it has passed, #16).
 * Used on Home (recent applications), Dashboard and Archive.
 *
 * @param application  an application object from the api
 * @param to           where tapping goes (default: its details page)
 * @param trailing     optional element on the right instead of the status badge (e.g. an "Unarchive" button)
 * @param action       optional button on the right, after the status badge (e.g. a star)
 * @example
 * {applications.map((application) => <ApplicationCard key={application.id} application={application} />)}
 */
export function ApplicationCard({ application, to, trailing, action }) {
  const { id, company, position, status, logoUrl, location, offer } = application
  // An offer that still needs an answer: accepted or declined ones don't have a deadline any more
  const respondBy = status === 'offer' && !['accepted', 'declined'].includes(offer?.decision) && offer?.respondBy
  const deadlinePassed = respondBy && isPast(respondBy)

  const body = (
    <>
      <Avatar src={logoUrl} alt={`${company} logo`} />
      <span className="application-card__text">
        <span className="application-card__company">{company}</span>
        <span className="application-card__meta">{position}</span>
        <span className="application-card__meta">{trailing ? location : applicationDateText(application)}</span>
        {respondBy && (
          <span className={`application-card__deadline ${deadlinePassed ? 'application-card__deadline--passed' : ''}`}>
            {deadlinePassed ? 'Respond-by date passed' : 'Respond by'} {formatShortDate(respondBy)}
          </span>
        )}
      </span>
    </>
  )

  // When there's a button on the card, only the left part is a link, so the button stays clickable on its own.
  if (trailing || action) {
    return (
      <Card className="application-card">
        <Card to={to ?? `/applications/${id}`} padding="none" className="application-card__link">
          {body}
          {action && <StatusBadge status={status} short />}
        </Card>
        {trailing ?? action}
      </Card>
    )
  }

  return (
    <Card to={to ?? `/applications/${id}`} className="application-card">
      {body}
      <StatusBadge status={status} short />
    </Card>
  )
}
