import './FilterChips.css'

/**
 * A horizontally scrolling row of chips, e.g. All / Applied / OA / Interview / Offer.
 * One chip is selected, or with `multiple`, any number of them (#63).
 *
 * @param options   list of { value, label }
 * @param value     selected value, or with `multiple` an array of selected values
 * @param onChange  called with the new value (or array)
 * @param multiple  let the user pick several chips. A chip with the value 'all' then means "nothing picked":
 *                  it's selected when the array is empty, and tapping it clears the selection.
 *
 * @example
 * const options = [{ value: 'all', label: 'All' }, ...APPLICATION_STATUSES.map(s => ({ value: s.value, label: s.shortLabel }))]
 * <FilterChips options={options} value={filter} onChange={setFilter} />
 * <FilterChips options={options} value={filters} onChange={setFilters} multiple />
 */
export function FilterChips({ options, value, onChange, label = 'Filter', multiple = false }) {
  function isSelected(option) {
    if (!multiple) return option.value === value
    return option.value === 'all' ? value.length === 0 : value.includes(option.value)
  }

  function handleClick(option) {
    if (!multiple) return onChange?.(option.value)
    if (option.value === 'all') return onChange?.([])
    // Tapping a selected chip unselects it; any other chip is added
    onChange?.(value.includes(option.value) ? value.filter((item) => item !== option.value) : [...value, option.value])
  }

  return (
    <div className="filter-chips" role={multiple ? 'group' : 'radiogroup'} aria-label={label}>
      {options.map((option) => {
        const selected = isSelected(option)
        return (
          <button
            key={option.value}
            type="button"
            role={multiple ? undefined : 'radio'}
            aria-checked={multiple ? undefined : selected}
            aria-pressed={multiple ? selected : undefined}
            className={`filter-chips__chip ${selected ? 'filter-chips__chip--selected' : ''}`}
            onClick={() => handleClick(option)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
