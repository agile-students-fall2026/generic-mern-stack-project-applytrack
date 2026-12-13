import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { Button, Card, FileUpload, Icon, Page, RadioGroup, SuccessDialog, Switch } from '../../components'
import { EXPORT_FORMATS, getLabel } from '../../constants'
import { downloadFile } from '../../utils/files'
import './ExportData.css'

/**
 * Import & Export screen: download all applications as a CSV or PDF file,
 * or add applications from a CSV file (same columns as the CSV export).
 * Issue: #78 · Wireframe: ux-design/prototype/export-data.png · Pop-up: export-complete.png
 */
export default function ExportData() {
  const navigate = useNavigate()
  const [format, setFormat] = useState('csv')
  const [includeArchived, setIncludeArchived] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null) // { fileName, count } after a successful export
  const [importFile, setImportFile] = useState(null) // the CSV file chosen to import
  const [importing, setImporting] = useState(false) // true while the file is being imported
  const [importError, setImportError] = useState('') // message shown if the import fails
  const [importResult, setImportResult] = useState(null) // { imported, skipped } after an import

  async function handleExport() {
    setExporting(true)
    setError('')
    try {
      const file = await api.exportApplications({ format, includeArchived })
      downloadFile(file.content, file.fileName, file.mimeType)
      setResult({ fileName: file.fileName, count: file.count })
    } catch (err) {
      setError(err.message)
    } finally {
      setExporting(false)
    }
  }
  // A new file replaces the last result, so the summary always matches the chosen file
  function chooseImportFile(file) {
    setImportFile(file)
    setImportResult(null)
    setImportError('')
  }

  async function handleImport() {
    setImporting(true)
    setImportError('')
    try {
      setImportResult(await api.importApplications(importFile))
      setImportFile(null) // ready for the next file
    } catch (err) {
      setImportError(err.message)
    } finally {
      setImporting(false)
    }
  }

  const formatLabel = getLabel(EXPORT_FORMATS, format)

  return (
    <Page title="Import & Export" back="/profile">
      <Card className="export__intro">
        <span className="export__icon">
          <Icon name="download" size={22} />
        </span>
        <h2>Download your applications</h2>
        <p className="text-muted text-small">Get a copy of everything you've tracked, to keep or share.</p>
      </Card>

      <section className="stack-sm">
        <h2 className="section-label">Format</h2>
        <Card>
          <RadioGroup label="Format" options={EXPORT_FORMATS} value={format} onChange={setFormat} />
        </Card>
      </section>

      <section className="stack-sm">
        <h2 className="section-label">Options</h2>
        <Card>
          <Switch label="Include archived applications" checked={includeArchived} onChange={setIncludeArchived} />
        </Card>
      </section>

      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}

      <Button fullWidth icon="download" loading={exporting} onClick={handleExport}>
        Export as {formatLabel}
      </Button>

      {/* Import: add applications from a CSV file, e.g. one kept in a spreadsheet */}
      <section className="stack-sm">
        <h2 className="section-label">Import from CSV</h2>
        <Card className="import">
          <p className="text-muted text-small">
            Add applications from a spreadsheet saved as CSV. Use the same columns as the CSV export, or start from the
            template. Only Company and Position are required.
          </p>
          {/* How to fill in the columns that need a set format */}
          <ul className="import__hints text-muted text-small">
            <li>Dates like 2026-12-01</li>
            <li>Status like Saved, Applied, Interview or Offer</li>
            <li>Archived and Starred as Yes or No</li>
            <li>Activity: one note per line, like 2026-12-01: Emailed the recruiter</li>
          </ul>
          <a className="import__template" href="/applytrack-import-template.csv" download>
            Download template
          </a>
          <FileUpload
            label="Choose a CSV file"
            accept=".csv,text/csv"
            fileName={importFile?.name}
            onChange={chooseImportFile}
          />
        </Card>
      </section>

      {importError && (
        <p className="field__error" role="alert">
          {importError}
        </p>
      )}

      <Button
        fullWidth
        variant="secondary"
        icon="upload"
        disabled={!importFile}
        loading={importing}
        onClick={handleImport}
      >
        Import applications
      </Button>

      {/* What happened: how many were added, and why any rows were skipped */}
      {importResult && (
        <Card className="import__result" role="status">
          <p className="import__count">
            {importResult.imported} {importResult.imported === 1 ? 'application' : 'applications'} imported
          </p>
          {importResult.skipped.length > 0 && (
            <>
              <p className="text-muted text-small">
                {importResult.skipped.length} {importResult.skipped.length === 1 ? 'row was' : 'rows were'} skipped:
              </p>
              <ul className="import__skipped">
                {importResult.skipped.map((item) => (
                  <li key={item.row}>
                    Row {item.row}: {item.reason}
                  </li>
                ))}
              </ul>
            </>
          )}
          {importResult.imported > 0 && (
            <Button variant="ghost" size="sm" to="/applications">
              View applications
            </Button>
          )}
        </Card>
      )}

      <SuccessDialog
        open={Boolean(result)}
        title="Export complete!"
        message={result && `${result.fileName} was downloaded with ${result.count} applications.`}
        doneLabel="Go to Dashboard"
        onDone={() => navigate('/applications')}
        secondaryLabel="Close"
        onSecondary={() => setResult(null)}
      />
    </Page>
  )
}
