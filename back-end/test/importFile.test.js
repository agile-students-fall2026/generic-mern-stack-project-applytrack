/*
 * Tests for reading CSV files in utils/importFile.js.
 * Owner: Bertin
 */
import { expect } from 'chai'
import { parseCsv, rowToApplication } from '../utils/importFile.js'
import { buildCsv } from '../utils/exportFile.js'

/** A row with the two required columns and any others given */
function row(cells = {}) {
  return { Company: 'Stripe', Position: 'Intern', ...cells }
}

describe('parseCsv', () => {
  // The header row becomes the column names, and each row becomes an object
  it('reads the columns and one object per row', () => {
    const { columns, rows } = parseCsv('Company,Position\nStripe,Intern\nAcme,Analyst\n')
    expect(columns).to.deep.equal(['Company', 'Position'])
    expect(rows).to.deep.equal([
      { Company: 'Stripe', Position: 'Intern' },
      { Company: 'Acme', Position: 'Analyst' },
    ])
  })

  // Exported files start with an invisible mark (BOM) and use Windows line endings
  it('handles the BOM and Windows line endings', () => {
    const { columns, rows } = parseCsv('\uFEFF"Company","Position"\r\n"Stripe","Intern"\r\n')
    expect(columns[0]).to.equal('Company')
    expect(rows[0].Company).to.equal('Stripe')
  })

  // Commas, quotes and line breaks inside quoted cells stay in the cell
  it('keeps commas, quotes and line breaks inside quoted cells', () => {
    const { rows } = parseCsv('Company,Position,Notes\n"Stripe, Inc",Intern,"Said ""great fit""\nCall back"\n')
    expect(rows[0].Company).to.equal('Stripe, Inc')
    expect(rows[0].Notes).to.equal('Said "great fit"\nCall back')
  })

  // A file exported from ApplyTrack can be read back
  it('reads a file made by the CSV export', () => {
    const exported = buildCsv([
      {
        company: 'Stripe',
        position: 'Intern',
        status: 'online-assessment',
        jobType: 'internship',
        dateApplied: '2026-10-02',
        activity: [{ date: '2026-12-01', text: 'Emailed' }],
      },
    ])
    const { rows } = parseCsv(exported)
    const { fields } = rowToApplication(rows[0])
    expect(fields.company).to.equal('Stripe')
    expect(fields.status).to.equal('online-assessment')
    expect(fields.activity).to.deep.equal([{ date: '2026-12-01', text: 'Emailed' }])
  })
})

describe('rowToApplication', () => {
  // Company and position are required, like on Add Application
  it('needs a company and a position', () => {
    expect(rowToApplication(row({ Company: '' })).error).to.equal('Company is required')
    expect(rowToApplication(row({ Position: ' ' })).error).to.equal('Position is required')
  })

  // Empty status and job type get the same defaults as Add Application
  it('uses Applied and Internship when status and job type are empty', () => {
    const { fields } = rowToApplication(row())
    expect(fields.status).to.equal('applied')
    expect(fields.jobType).to.equal('internship')
  })

  // The names the app shows and the stored values both work, in any case
  it('accepts status and job type names or values', () => {
    expect(rowToApplication(row({ Status: 'Online Assessment' })).fields.status).to.equal('online-assessment')
    expect(rowToApplication(row({ Status: 'INTERVIEW' })).fields.status).to.equal('interview')
    expect(rowToApplication(row({ 'Job type': 'full-time' })).fields.jobType).to.equal('full-time')
  })

  // Anything else is reported
  it('reports an unknown status or job type', () => {
    expect(rowToApplication(row({ Status: 'Ghosted' })).error).to.equal('Unknown status "Ghosted"')
    expect(rowToApplication(row({ 'Job type': 'Contract' })).error).to.equal('Unknown job type "Contract"')
  })

  // Dates must be written as YYYY-MM-DD, like everywhere in the app
  it('checks the dates', () => {
    expect(rowToApplication(row({ 'Date applied': '2026-12-01' })).fields.dateApplied).to.equal('2026-12-01')
    expect(rowToApplication(row({ 'Date applied': '12/1/2026' })).error).to.equal(
      'Date applied must look like 2026-12-01',
    )
    expect(rowToApplication(row({ Status: 'Saved', 'Apply by': '2026-02-30' })).error).to.equal(
      'Apply by must look like 2026-12-01',
    )
  })

  // A saved job keeps its apply-by date and has no date applied
  it('keeps the apply-by date only for saved jobs', () => {
    const saved = rowToApplication(row({ Status: 'Saved', 'Apply by': '2027-01-15', 'Date applied': '2026-12-01' }))
    expect(saved.fields.applyBy).to.equal('2027-01-15')
    expect(saved.fields.dateApplied).to.equal('')
    expect(rowToApplication(row({ 'Apply by': '2027-01-15' })).fields.applyBy).to.equal('')
  })

  // Links and emails are checked like on Add Application
  it('checks the job posting link and recruiter email', () => {
    expect(rowToApplication(row({ 'Job posting': 'not a link' })).error).to.equal('Job posting must be a valid link')
    expect(rowToApplication(row({ 'Recruiter email': 'sam@' })).error).to.equal('Recruiter email must be a valid email')
  })

  // The recruiter columns become one recruiter contact
  it('turns the recruiter columns into a contact', () => {
    const { fields } = rowToApplication(row({ Recruiter: 'Sam Lee', 'Recruiter email': 'sam@stripe.example' }))
    expect(fields.recruiters).to.deep.equal([{ name: 'Sam Lee', email: 'sam@stripe.example', phone: '' }])
    expect(rowToApplication(row()).fields.recruiters).to.deep.equal([])
  })

  // Archived and Starred are Yes/No columns in the export
  it('reads Yes/No columns', () => {
    const { fields } = rowToApplication(row({ Archived: 'Yes', Starred: 'no' }))
    expect(fields.archived).to.equal(true)
    expect(fields.starred).to.equal(false)
    expect(rowToApplication(row({ Starred: 'maybe' })).error).to.equal('Starred must be Yes or No')
  })

  // One activity note per line, like the export writes them
  it('reads the activity notes', () => {
    const { fields } = rowToApplication(row({ Activity: '2026-12-01: Emailed\n2026-12-05: Got a call back' }))
    expect(fields.activity).to.deep.equal([
      { date: '2026-12-01', text: 'Emailed' },
      { date: '2026-12-05', text: 'Got a call back' },
    ])
  })

  // A note line that doesn't start with a date is reported with its line number
  it('reports an activity line without a date', () => {
    const { error } = rowToApplication(row({ Activity: '2026-12-01: Emailed\nCalled them' }))
    expect(error).to.equal('Activity line 2 must look like "2026-12-01: Emailed the recruiter"')
  })
})
