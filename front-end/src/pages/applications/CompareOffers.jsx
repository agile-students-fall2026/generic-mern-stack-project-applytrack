import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import { EmptyState, ErrorState, LoadingState, Page, Switch } from '../../components'
import { getLabel, OFFER_DECISIONS } from '../../constants'
import { useApi } from '../../hooks/useApi'
import { formatDate } from '../../utils/format'
import './CompareOffers.css'

// One row per detail: its label and how to read it from an application
const ROWS = [
  { label: 'Position', value: (application) => application.position },
  { label: 'Base salary', value: (application) => application.offer.baseSalary },
  { label: 'Signing bonus', value: (application) => application.offer.signingBonus },
  { label: 'Start date', value: (application) => formatDate(application.offer.startDate) },
  { label: 'Location', value: (application) => application.offer.location || application.location },
  { label: 'Respond by', value: (application) => formatDate(application.offer.respondBy), highlight: true },
  { label: 'Decision', value: (application) => getLabel(OFFER_DECISIONS, application.offer.decision) },
]

// Compare Offers screen: the user's offers side by side, one column each
export default function CompareOffers() {
  // Whether archived applications and declined offers are included
  const [showAll, setShowAll] = useState(false)
  const { data: offers, loading, error, reload } = useApi(() => api.getOffers({ all: showAll }), [showAll])

  const toggle = <Switch label="Show archived and declined offers" checked={showAll} onChange={setShowAll} />

  // Show a spinner while the data is loading
  if (loading && !offers) {
    return (
      <Page title="Compare offers" back>
        <LoadingState />
      </Page>
    )
  }

  // Show an error with a retry button if loading failed
  if (error) {
    return (
      <Page title="Compare offers" back>
        <ErrorState message={error.message} onRetry={reload} />
      </Page>
    )
  }

  // The offer that needs an answer first (the list comes sorted, soonest respond-by first)
  const soonestId = offers.find((application) => application.offer.respondBy)?.id

  return (
    <Page title="Compare offers" back>
      {toggle}

      {offers.length < 2 ? (
        <EmptyState
          icon="briefcase"
          title="Not enough offers to compare"
          message="Once you have 2 or more offers, they show up here side by side."
        />
      ) : (
        // Scrolls sideways on small screens when there are many offers
        <div className="compare-offers__scroll">
          <table className="compare-offers__table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="visually-hidden">Detail</span>
                </th>
                {offers.map((application) => (
                  <th key={application.id} scope="col">
                    <Link to={`/applications/${application.id}/offer`}>{application.company}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {offers.map((application) => (
                    <td
                      key={application.id}
                      className={row.highlight && application.id === soonestId ? 'compare-offers__soonest' : undefined}
                    >
                      {row.value(application) || '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  )
}
