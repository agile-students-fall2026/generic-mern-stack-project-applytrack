import './Calendar.css'

/**
 * One day on the calendar. A dot under the number means the day has events.
 */
export function CalendarBlock({ date, isToday = false, isSelected = false, hasEvents = false, onSelect }) {
  if (date === null) {
    {
      /* empty calendar cell*/
    }
    return <div className="calendar-empty" />
  }

  const classes = [
    'calendar-block',
    isToday ? 'calendar-block--today' : '',
    isSelected ? 'calendar-block--selected' : '',
  ].join(' ')

  return (
    <button
      type="button"
      className={classes}
      onClick={onSelect}
      aria-pressed={isSelected}
      aria-label={hasEvents ? `${date}, has events` : String(date)}
    >
      <span className="calendar-block-day">{date}</span>
      <span
        className={`calendar-block-event-indicator ${hasEvents ? '' : 'calendar-block-event-indicator--none'}`}
        aria-hidden="true"
      />
    </button>
  )
}
