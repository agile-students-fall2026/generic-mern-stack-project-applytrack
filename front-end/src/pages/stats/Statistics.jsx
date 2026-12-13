import {
  Page,
  LoadingState,
  ErrorState,
  StatCard,
  StatCardBar,
  CompoundBar,
  StatusBarChart,
  Icon,
  Card,
  EmptyState,
  Button,
} from '../../components'
import { useApi } from '../../hooks/useApi'
import { api } from '../../api'
import { JOB_TYPES } from '../../constants'
import SourceResponseRates from './SourceResponseRates'
import './Statistics.css'

/**
 * Statistics screen.
 * Owner: Ryan · Issues: #77
 * Wireframe: ux-design/prototype/statistics.png
 *
 * Load with api.getStatistics(); use StatCard in a .stat-grid.
 */

async function loadStatistics() {
  const statistics = await api.getStatistics()

  return statistics
}

function formatNumber(value) {
  return Number(value ?? 0).toLocaleString()
}

function formatPercent(value) {
  return `${Number(value ?? 0).toFixed(1)}%`
}

/** e.g. "18 days", "1 day", or "—" when nothing has had a response yet (the back-end sends null) */
function formatDays(value) {
  if (value === null || value === undefined) return '—'
  return `${value} ${value === 1 ? 'day' : 'days'}`
}

/**
 * One row per job type, so the section shows 0% bars instead of nothing when there's no data yet.
 * The back-end leaves out job types with no applications, and adds "other" for blank or unknown ones.
 */
function jobTypeRows(byJobType) {
  const empty = { total: 0, responded: 0, responseRate: 0 }
  const rows = JOB_TYPES.map((type) => ({ value: type.value, label: type.label, ...(byJobType[type.value] ?? empty) }))
  if (byJobType.other) rows.push({ value: 'other', label: 'Other', ...byJobType.other })
  return rows
}

/**
 * A section with a heading that collapses and expands it when tapped. Starts open.
 * Uses the browser's <details>, so it works with the keyboard and screen readers without any state.
 */
function CollapsibleSection({ title, children }) {
  return (
    <details className="statistics__section" open>
      <summary className="statistics__section-header">
        <h3>{title}</h3>
        <Icon name="chevron-down" className="statistics__chevron" />
      </summary>
      <div className="statistics__group">{children}</div>
    </details>
  )
}

export default function Statistics() {
  const { data, loading, error, reload } = useApi(loadStatistics, [])

  if (loading && !data) {
    return (
      <Page title="Statistics">
        <LoadingState />
      </Page>
    )
  }

  if (error) {
    return (
      <Page title="Statistics">
        <ErrorState message={error.message} onRetry={reload} />
      </Page>
    )
  }

  const stats = data ?? {}

  const totalApplications = stats.totalApplied ?? 0
  // "active" also counts interviews, which have their own number, so Pending leaves them out (otherwise
  // the Application Status and Outcomes bars count those applications twice)
  const pending = Math.max(0, (stats.active ?? 0) - (stats.interviews ?? 0))
  const interviews = stats.interviews ?? 0
  const offers = stats.offers ?? 0
  const rejected = stats.rejections ?? 0
  // Calculated by the back-end (GET /api/statistics)
  const responseRate = stats.responseRate ?? 0
  const conversion = stats.conversion ?? {}
  const byJobType = stats.responseRateByJobType ?? {}

  // New users (nothing applied to yet) only see what to do first, not a page of zeros
  if (totalApplications === 0) {
    return (
      <Page title="Statistics">
        <Card>
          <EmptyState
            icon="chart"
            title="No statistics yet"
            message="Add an application you've applied to, and your response rate, conversion and response times will show up here."
            action={
              <Button to="/applications/new" icon="plus" size="sm">
                Add application
              </Button>
            }
          />
        </Card>
      </Page>
    )
  }

  return (
    <Page title="Statistics">
      <div className="stat-grid--two">
        <StatCard label="Total Applied" value={formatNumber(totalApplications)} />
        <StatCard label="Pending" value={formatNumber(pending)} />
        <StatCard label="Interviews" value={formatNumber(interviews)} />
        <StatCard label="Offers" value={formatNumber(offers)} />
      </div>
      <StatCardBar label="Response Rate" value={formatPercent(responseRate)} percentage={responseRate} />
      <StatCard label="Avg. Time to First Response" value={formatDays(stats.avgDaysToFirstResponse)} />

      <CollapsibleSection title="Conversion">
        <StatCardBar
          label={`Applied to Interview (${conversion.interview ?? 0} of ${conversion.applied ?? 0})`}
          value={formatPercent(conversion.appliedToInterview)}
          percentage={conversion.appliedToInterview}
        />
        <StatCardBar
          label={`Interview to Offer (${conversion.offer ?? 0} of ${conversion.interview ?? 0} interviewed)`}
          value={formatPercent(conversion.interviewToOffer)}
          percentage={conversion.interviewToOffer}
        />
        <StatCardBar
          label={`Applied to Offer (${conversion.offer ?? 0} of ${conversion.applied ?? 0})`}
          value={formatPercent(conversion.appliedToOffer)}
          percentage={conversion.appliedToOffer}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Response Rate by Job Type">
        {jobTypeRows(byJobType).map((row) => (
          <StatCardBar
            key={row.value}
            label={`${row.label} (${row.responded} of ${row.total})`}
            value={formatPercent(row.responseRate)}
            percentage={row.responseRate}
          />
        ))}
      </CollapsibleSection>

      <CollapsibleSection title="Response Rate by Source">
        <SourceResponseRates bySource={stats.responseRateBySource} />
      </CollapsibleSection>

      <CollapsibleSection title="Application Status">
        <StatusBarChart
          entries={[
            { label: 'Pending', value: pending },
            { label: 'Interviews', value: interviews },
            { label: 'Offers', value: offers },
            { label: 'Rejected', value: rejected },
          ]}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Outcomes">
        <CompoundBar
          entries={[
            // Theme grays (styles/theme.css), so the bar matches the rest of the app in light and dark mode
            { label: 'Pending', value: pending, color: 'var(--color-text-subtle)' },
            { label: 'Interviews', value: interviews, color: 'var(--color-text-muted)' },
            { label: 'Offers', value: offers, color: 'var(--color-primary)' },
            { label: 'Rejected', value: rejected, color: 'var(--color-border-strong)' },
          ]}
        />
      </CollapsibleSection>
    </Page>
  )
}
