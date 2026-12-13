import { api } from '../../api'
import {
  ApplicationCard,
  Button,
  EmptyState,
  ErrorState,
  FilterChips,
  IconButton,
  LoadingState,
  OptionSheet,
  Page,
  SearchBar,
} from '../../components'
import { APPLICATION_STATUSES, getLabel, SORT_OPTIONS } from '../../constants'
import { useApi } from '../../hooks/useApi'
import { useState } from 'react'
import { StarButton } from './StarButton'
import './Dashboard.css'

// "All", "Starred", then one chip per status, using the short labels (e.g. "OA")
const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'starred', label: 'Starred' },
  ...APPLICATION_STATUSES.map((status) => ({ value: status.value, label: status.shortLabel })),
]

// Statuses in pipeline order, used when sorting by status
const STATUS_ORDER = APPLICATION_STATUSES.map((status) => status.value)

// Compare two applications by date applied. Saved jobs have no date applied, so they always go last.
function compareByDate(a, b, newestFirst) {
  if (!a.dateApplied || !b.dateApplied) return !a.dateApplied - !b.dateApplied
  return newestFirst ? b.dateApplied.localeCompare(a.dateApplied) : a.dateApplied.localeCompare(b.dateApplied)
}

// Return a sorted copy of the list for the chosen sort option
function sortApplications(list, sortBy) {
  const sorted = [...list]
  if (sortBy === 'newest') sorted.sort((a, b) => compareByDate(a, b, true))
  if (sortBy === 'oldest') sorted.sort((a, b) => compareByDate(a, b, false))
  if (sortBy === 'company') sorted.sort((a, b) => a.company.localeCompare(b.company))
  if (sortBy === 'status') sorted.sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status))
  return sorted
}
// Whether an application fits the selected chips (#63). Nothing selected shows everything.
// Starred keeps only starred applications; picked statuses keep applications with any of them.
function matchesChips(application, chips) {
  if (chips.includes('starred') && !application.starred) return false
  const statuses = chips.filter((chip) => chip !== 'starred')
  return statuses.length === 0 || statuses.includes(application.status)
}
// Dashboard screen: lists all current (not archived) applications
export default function Dashboard() {
  // Load the applications and track loading/error state
  const { data: applications, setData, loading, error, reload } = useApi(() => api.getApplications(), [])

  // Which chips are selected: any number of statuses, and Starred (empty means All)
  const [selectedChips, setSelectedChips] = useState([])

  // "+" button in the header that opens Add Application
  const addButton = <IconButton icon="plus" label="Add application" variant="primary" to="/applications/new" />

  // What the user typed in the search box
  const [search, setSearch] = useState('')

  // Current sort option and whether the sort pop-up is open
  const [sortBy, setSortBy] = useState('newest')
  const [sortOpen, setSortOpen] = useState(false)

  // Show a spinner while the data is loading
  if (loading && !applications) {
    return (
      <Page title="Applications" action={addButton}>
        <LoadingState />
      </Page>
    )
  }

  // Show an error with a retry button if loading failed
  if (error) {
    return (
      <Page title="Applications" action={addButton}>
        <ErrorState message={error.message} onRetry={reload} />
      </Page>
    )
  }
  // Put a saved application back in the list, e.g. right after starring it
  const updateApplication = (updated) =>
    setData((list) => list.map((item) => (item.id === updated.id ? updated : item)))
  // How many current applications have an offer (the Compare offers button shows from 2)
  const offerCount = applications.filter((application) => application.offer).length
  // Search text in lowercase, so "stripe" also finds "Stripe"
  const query = search.trim().toLowerCase()
  // Only the applications that match both the search and the selected status
  const visibleApplications = sortApplications(
    applications.filter(
      (application) =>
        matchesChips(application, selectedChips) &&
        (application.company.toLowerCase().includes(query) || application.position.toLowerCase().includes(query)),
    ),
    sortBy,
  )
  // Whether a search or a status filter is active
  const filtering = query !== '' || selectedChips.length > 0

  return (
    <Page title="Applications" action={addButton}>
      {/* Search by company or position */}
      <SearchBar value={search} onChange={setSearch} placeholder="Search company or position" />
      {/* Status filter chips: pick one or more */}
      <FilterChips
        options={STATUS_FILTERS}
        value={selectedChips}
        onChange={setSelectedChips}
        label="Filter by status"
        multiple
      />

      {/* How many applications are shown, plus a way to clear the filter */}
      <div className="dashboard__meta">
        <div className="dashboard__meta-left">
          <span className="dashboard__count">
            {visibleApplications.length} {visibleApplications.length === 1 ? 'application' : 'applications'}
          </span>
          {filtering && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('')
                setSelectedChips([])
              }}
            >
              Clear filter
            </Button>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setSortOpen(true)}>
          Sort: {getLabel(SORT_OPTIONS, sortBy)}
        </Button>
      </div>

      {/* One card per matching application, or a message if there are none */}
      {visibleApplications.length > 0 ? (
        <div className="card-list">
          {visibleApplications.map((application) => (
            <ApplicationCard
              key={application.id}
              application={application}
              action={<StarButton application={application} onChange={updateApplication} />}
            />
          ))}
        </div>
      ) : (
        <EmptyState title="No applications match" message="Try a different search or status." />
      )}

      {/* Links to the archived applications and, with 2 or more offers, the offer comparison */}
      <div className="dashboard__archived">
        {offerCount >= 2 && (
          <Button variant="ghost" size="sm" icon="briefcase" to="/offers/compare">
            Compare offers
          </Button>
        )}
        <Button variant="ghost" size="sm" icon="archive" to="/archive">
          View archived
        </Button>
      </div>

      {/* Sort pop-up */}
      <OptionSheet
        open={sortOpen}
        title="Sort by"
        options={SORT_OPTIONS}
        value={sortBy}
        onSelect={(value) => {
          setSortBy(value)
          setSortOpen(false)
        }}
        onCancel={() => setSortOpen(false)}
      />
    </Page>
  )
}
