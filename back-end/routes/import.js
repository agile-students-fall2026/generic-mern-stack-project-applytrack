/*
 * /api/import: create applications from a CSV file, e.g. one the student kept in a spreadsheet.
 * Owner: Bertin
 *
 * The columns are the same as the CSV export, so an exported file can be imported back.
 * Rows that can't be imported are skipped and reported with their row number, so the user can fix them.
 */
import { Router } from 'express'
import multer from 'multer'
import { Application } from '../models/index.js'
import { httpError } from '../middleware/errors.js'
import { todayString } from '../utils/ids.js'
import { normalize } from '../utils/text.js'
import { syncApplyByEvent } from '../utils/applyByEvent.js'
import { MAX_ROWS, parseCsv, REQUIRED_COLUMNS, rowToApplication } from '../utils/importFile.js'

const router = Router()

// multer reads the uploaded file into memory (it's only read once, so it isn't saved to disk)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 }, // 1 MB
  // Check the file name, not the file type: Windows often labels CSV files as Excel files
  fileFilter: (req, file, done) => {
    if (file.originalname.toLowerCase().endsWith('.csv')) done(null, true)
    else done(httpError(400, 'Choose a .csv file'))
  },
})

/** The key used to spot duplicates: company and position, ignoring case and extra spaces */
function duplicateKey(company, position) {
  return `${normalize(company)}|${normalize(position)}`
}

/**
 * POST /api/import  (front-end: importApplications)
 * Send the file as form data in a field named "file".
 * 201 -> { imported: 12, skipped: [{ row: 5, reason: 'Company is required' }] }
 *   Row numbers match the spreadsheet: the header is row 1, so the first application is row 2.
 * 400 no file, not a .csv file, bigger than 1 MB, missing the Company or Position column, or too many rows.
 */
router.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) throw httpError(400, 'Choose a .csv file')

  // Read the file; a file that isn't valid CSV (e.g. a quote that's never closed) is refused
  let parsed
  try {
    parsed = parseCsv(req.file.buffer.toString('utf8'))
  } catch {
    throw httpError(400, "The file couldn't be read as CSV")
  }
  const { columns, rows } = parsed

  const missing = REQUIRED_COLUMNS.filter((column) => !columns.includes(column))
  if (missing.length > 0) throw httpError(400, `The file needs a ${missing.join(' and a ')} column`)
  if (rows.length === 0) throw httpError(400, 'The file has no applications in it')
  if (rows.length > MAX_ROWS) throw httpError(400, `A file can have at most ${MAX_ROWS} applications`)

  // Company + position of every application the user already has, to skip duplicates
  const existing = await Application.find({ user: req.user.id }, 'company position')
  const seen = new Set(existing.map((application) => duplicateKey(application.company, application.position)))

  const toCreate = []
  const skipped = []
  for (const [index, row] of rows.entries()) {
    const rowNumber = index + 2 // + 1 for the header row, + 1 because spreadsheets count from 1
    const { fields, error } = rowToApplication(row)
    if (error) {
      skipped.push({ row: rowNumber, reason: error })
      continue
    }

    // Skip rows that match an application the user has, or an earlier row in the same file
    const key = duplicateKey(fields.company, fields.position)
    if (seen.has(key)) {
      skipped.push({ row: rowNumber, reason: `${fields.company} – ${fields.position} is already in your applications` })
      continue
    }
    seen.add(key)

    toCreate.push({
      ...fields,
      user: req.user.id,
      // Same defaults as Add Application
      dateApplied: fields.status === 'saved' ? '' : fields.dateApplied || todayString(),
      logoUrl: `https://picsum.photos/seed/${encodeURIComponent(fields.company.toLowerCase())}/96/96`,
      statusHistory: [{ status: fields.status, date: todayString() }],
    })
  }

  // Save every valid row at once
  const created = await Application.insertMany(toCreate)

  // Saved jobs with an apply-by date get their deadline event, like when they're added by hand
  for (const application of created) {
    if (application.status === 'saved' && application.applyBy) await syncApplyByEvent(application, req.user)
  }

  res.status(201).json({ imported: created.length, skipped })
})

// multer reports a file that's too big as an error; turn it into a clear message for the user
router.use((error, req, res, next) => {
  if (error.code === 'LIMIT_FILE_SIZE') next(httpError(400, 'The file must be 1 MB or smaller'))
  else next(error)
})

export default router
