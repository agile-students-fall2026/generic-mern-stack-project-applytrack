import { StatCardBar } from '../../components'
import { SOURCES } from '../../constants'

/**
 * Response rate for each source on the Statistics page (#240), e.g. "LinkedIn (3 of 4)  75.0%".
 * Owner: Kumneger
 *
 * @param bySource  stats.responseRateBySource from GET /api/statistics: { linkedin: { total, responded, responseRate } }.
 *                  Only sources with applications are in it; "none" is the applications without a source.
 */
export default function SourceResponseRates({ bySource = {} }) {
  const rows = SOURCES.filter((source) => bySource[source.value]).map((source) => ({
    ...source,
    ...bySource[source.value],
  }))
  if (bySource.none) rows.push({ value: 'none', label: 'Not set', ...bySource.none })

  if (rows.length === 0) return null

  return (
    <div className="stack-sm">
      {rows.map((row) => (
        <StatCardBar
          key={row.value}
          label={`${row.label} (${row.responded} of ${row.total})`}
          value={`${row.responseRate.toFixed(1)}%`}
          percentage={row.responseRate}
        />
      ))}
      {/* Nothing to compare yet when no application has a source */}
      {rows.length === 1 && rows[0].value === 'none' && (
        <p className="text-muted text-small">Add a source to your applications to see which ones get responses.</p>
      )}
    </div>
  )
}
