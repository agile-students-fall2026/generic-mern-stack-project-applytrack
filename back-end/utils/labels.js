/*
 * The names shown to users for the values stored in the data (e.g. "online-assessment" -> "Online Assessment").
 * Same names as the front-end's constants/index.js, so exported files match what the app shows.
 */

export const STATUS_LABELS = {
  saved: 'Saved',
  applied: 'Applied',
  'online-assessment': 'Online Assessment',
  'recruiter-screen': 'Recruiter Screen',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
}

// The round type of an interview event (ROUND_TYPES in the front-end)
export const ROUND_TYPE_LABELS = {
  phone: 'Screen',
  technical: 'Technical',
  behavioral: 'Behavioral',
  final: 'Final',
  other: 'Other',
}

export const JOB_TYPE_LABELS = {
  internship: 'Internship',
  'full-time': 'Full-time',
  'part-time': 'Part-time',
}
