/*
 * Reads an uploaded CSV file for CSV import: turns each row into the fields of a new application,
 * or a reason why the row can't be imported. The columns are the same as the CSV export (utils/exportFile.js),
 * so an exported file can be imported back.
 * Owner: Bertin
 */
import { parse } from 'csv-parse/sync'
import validator from 'validator'
import { JOB_TYPE_LABELS, SOURCE_LABELS, STATUS_LABELS } from './labels.js'

// The most rows one file can have, so a single upload can't flood the database
export const MAX_ROWS = 500

// The columns that must be in the file
export const REQUIRED_COLUMNS = ['Company', 'Position']

/**
 * Finds the stored value for a label or a value from a list, ignoring upper/lower case.
 * "Online Assessment" and "online-assessment" both give "online-assessment"; anything else gives undefined.
 */
function findValue(labels, text) {
  const wanted = text.toLowerCase()
  return Object.keys(labels).find((value) => value === wanted || labels[value].toLowerCase() === wanted)
}

/** True for a real date written as YYYY-MM-DD, e.g. "2026-12-01" */
function isDate(text) {
  return validator.isDate(text, { format: 'YYYY-MM-DD', strictMode: true })
}

/** "Yes"/"No" (or "true"/"false") to true/false; an empty cell is false; anything else is null */
function toBoolean(text) {
  const value = text.toLowerCase()
  if (value === 'yes' || value === 'true') return true
  if (value === 'no' || value === 'false' || value === '') return false
  return null
}

/**
 * Turns the Activity cell, one note per line like "2026-12-01: Emailed the recruiter", into notes.
 * Returns { notes } or { error }.
 */
function toActivity(text) {
  const notes = []
  const lines = text.split(/\r?\n/).filter((line) => line.trim())
  for (const [index, line] of lines.entries()) {
    const match = line.match(/^\s*(\d{4}-\d{2}-\d{2}):\s*(.+)$/)
    if (!match || !isDate(match[1])) {
      return { error: `Activity line ${index + 1} must look like "2026-12-01: Emailed the recruiter"` }
    }
    if (match[2].trim().length > 500) return { error: `Activity line ${index + 1} is longer than 500 characters` }
    notes.push({ date: match[1], text: match[2].trim() })
  }
  return { notes }
}

/**
 * Reads the CSV text. Handles the invisible mark at the start of exported files (BOM),
 * Windows line endings, and commas, quotes and line breaks inside quoted cells.
 * Returns { columns, rows }: the column names, and one object per row like { Company: 'Stripe', ... }.
 */
export function parseCsv(text) {
  let columns = []
  const rows = parse(text, {
    bom: true,
    columns: (header) => {
      columns = header.map((name) => name.trim())
      return columns
    },
    skip_empty_lines: true,
    relax_column_count: true, // a row with fewer cells than the header just has empty cells
    trim: true,
  })
  return { columns, rows }
}

/**
 * Turns one CSV row into the fields of a new application.
 * Returns { fields } when the row can be imported, or { error } with the reason it can't.
 * Columns the app doesn't know (and "Resume used", since the file itself isn't in the CSV) are ignored.
 */
export function rowToApplication(row) {
  const cell = (column) => (row[column] ?? '').trim()

  const company = cell('Company')
  const position = cell('Position')
  if (!company) return { error: 'Company is required' }
  if (!position) return { error: 'Position is required' }

  // Status and job type can be the names the app shows ("Online Assessment") or the stored values
  const status = cell('Status') ? findValue(STATUS_LABELS, cell('Status')) : 'applied'
  if (!status) return { error: `Unknown status "${cell('Status')}"` }
  const jobType = cell('Job type') ? findValue(JOB_TYPE_LABELS, cell('Job type')) : 'internship'
  if (!jobType) return { error: `Unknown job type "${cell('Job type')}"` }
  // Source is optional: an empty cell means no source
  const source = cell('Source') ? findValue(SOURCE_LABELS, cell('Source')) : ''
  if (source === undefined) return { error: `Unknown source "${cell('Source')}"` }

  const dateApplied = cell('Date applied')
  if (dateApplied && !isDate(dateApplied)) return { error: 'Date applied must look like 2026-12-01' }
  const applyBy = cell('Apply by')
  if (applyBy && !isDate(applyBy)) return { error: 'Apply by must look like 2026-12-01' }

  const jobPostingUrl = cell('Job posting')
  if (jobPostingUrl && !validator.isURL(jobPostingUrl)) return { error: 'Job posting must be a valid link' }

  const recruiterName = cell('Recruiter')
  const recruiterEmail = cell('Recruiter email')
  if (recruiterEmail && !validator.isEmail(recruiterEmail)) return { error: 'Recruiter email must be a valid email' }

  const archived = toBoolean(cell('Archived'))
  if (archived === null) return { error: 'Archived must be Yes or No' }
  const starred = toBoolean(cell('Starred'))
  if (starred === null) return { error: 'Starred must be Yes or No' }

  const { notes: activity, error: activityError } = toActivity(cell('Activity'))
  if (activityError) return { error: activityError }

  return {
    fields: {
      company,
      position,
      location: cell('Location'),
      jobType,
      source,
      status,
      // Like Add Application: a saved job has no date applied, any other status defaults to today (set by the route)
      dateApplied: status === 'saved' ? '' : dateApplied,
      applyBy: status === 'saved' ? applyBy : '',
      jobPostingUrl,
      recruiters: recruiterName || recruiterEmail ? [{ name: recruiterName, email: recruiterEmail, phone: '' }] : [],
      notes: cell('Notes'),
      archived,
      starred,
      activity,
    },
  }
}
