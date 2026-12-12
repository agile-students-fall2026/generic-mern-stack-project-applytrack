/*
 * Helpers shared by the Add Application and Edit Application screens.
 */
import { validateEmail, validateRequired } from '../../utils/validation'

/** An empty recruiter contact */
export function emptyRecruiter() {
  return { name: '', email: '', phone: '' }
}

/**
 * Checks the form and returns the error messages ('' means no error).
 * Company and position are required. A recruiter's email is optional,
 * but if one is typed it must look like an email.
 */
export function getApplicationErrors(form) {
  return {
    company: validateRequired(form.company, 'Company'),
    position: validateRequired(form.position, 'Position'),
    recruiterEmails: form.recruiters.map((recruiter) => (recruiter.email ? validateEmail(recruiter.email) : '')),
  }
}

/** True when getApplicationErrors() found no problems */
export function isApplicationValid(errors) {
  return !errors.company && !errors.position && errors.recruiterEmails.every((message) => !message)
}

/** Leaves out recruiter contacts that were left completely empty */
export function removeEmptyRecruiters(recruiters) {
  return recruiters.filter((recruiter) => recruiter.name.trim() || recruiter.email.trim() || recruiter.phone.trim())
}

/**
 * The form data as it's sent to the api: empty recruiters left out, and only the date that fits the status.
 * A saved job has no date applied yet; any other status doesn't need an apply-by date.
 */
export function prepareApplication(form) {
  const application = { ...form, recruiters: removeEmptyRecruiters(form.recruiters) }
  if (form.status === 'saved') application.dateApplied = ''
  else application.applyBy = ''
  return application
}
