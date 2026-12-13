import './Calendar.css'
import { useState } from 'react'
import { CalendarBlock } from './CalendarBlock'
import { Card } from '../Card/Card'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function toDateString(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * A month calendar. Today is highlighted, and days that have events get a dot.
 *
 * @param selectedDate  the selected day as "YYYY-MM-DD", or ''
 * @param onSelectDate  called with a day as "YYYY-MM-DD" when it's tapped
 * @param eventDates    the days that have events, as "YYYY-MM-DD" strings (repeats are fine)
 */
export function Calendar({ selectedDate, onSelectDate, eventDates = [] }) {
  const [currentDate, setCurrentDate] = useState(new Date())
  const daysWithEvents = new Set(eventDates)

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()

  const firstDayIndex = new Date(year, month, 1).getDay()
  const totalDays = new Date(year, month + 1, 0).getDate()

  const blanks = Array(firstDayIndex).fill(null)

  //days start from 1 instead of 0
  const days = Array.from({ length: totalDays }, (_, i) => i + 1)

  //Combine blank starter cells with actual days
  const calendarCells = [...blanks, ...days]

  //Change month -> Use later as prep
  const changeMonth = (offset) => {
    setCurrentDate(new Date(year, month + offset, 1))
  }

  //month name for header by formatting the current date
  const monthName = currentDate.toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  })

  return (
    <Card className="calendar">
      {/* Calendar Header */}
      <div className="calendar-header">
        <h2>{monthName}</h2>

        <div className="calendar-navigation">
          <button onClick={() => changeMonth(-1)}>&lt;</button>

          <button onClick={() => changeMonth(1)}>&gt;</button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="calendar-grid">
        {/* Weekday Labels */}
        {WEEKDAYS.map((day) => (
          <div className="calendar-weekday" key={day}>
            {day}
          </div>
        ))}

        {/* Calendar Days */}
        {calendarCells.map((day, index) => (
          <CalendarBlock
            key={index}
            date={day}
            isToday={
              day !== null &&
              day === new Date().getDate() &&
              month === new Date().getMonth() &&
              year === new Date().getFullYear()
            }
            isSelected={day !== null && toDateString(year, month, day) === selectedDate}
            hasEvents={day !== null && daysWithEvents.has(toDateString(year, month, day))}
            onSelect={() => onSelectDate?.(toDateString(year, month, day))}
          />
        ))}
      </div>
    </Card>
  )
}
