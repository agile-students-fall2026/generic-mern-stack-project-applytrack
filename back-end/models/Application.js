/*
 * Application: one job or internship application. Collection: applications.
 * Routes: routes/applications.js (Bertin, Estifanos, Ryan), routes/statistics.js and routes/export.js
 */
import mongoose from 'mongoose'
import { idField, toJSON } from './shared.js'

const recruiterSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
  },
  { _id: false },
)

const statusChangeSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    date: { type: String, required: true }, // "YYYY-MM-DD"
  },
  { _id: false },
)

// ARCHIVED: interview rounds are now interview events (Event.roundType and Event.interviewer in models/Event.js).
// Kept only so `npm run migrate:rounds` (data/migrateInterviewRounds.js) can move older rounds into events.
const interviewRoundSchema = new mongoose.Schema(
  {
    _id: idField('round'),
    name: { type: String, required: true, trim: true },
    type: { type: String, default: '' },
    date: { type: String, default: '' },
    interviewer: { type: String, default: '' },
    notes: { type: String, default: '' },
  },
  { toJSON },
)

// One dated note in the activity log, e.g. { date: "2026-12-01", text: "Emailed the recruiter" }
const activityNoteSchema = new mongoose.Schema(
  {
    _id: idField('note'),
    text: { type: String, required: true, trim: true },
    date: { type: String, required: true }, // "YYYY-MM-DD"
  },
  { toJSON },
)

const offerSchema = new mongoose.Schema(
  {
    baseSalary: String,
    signingBonus: String,
    startDate: String,
    location: String,
    respondBy: String, // "YYYY-MM-DD"
    remindBefore: String, // e.g. "2-days"
    decision: String, // pending, accepted or declined
    notes: String,
    reminderSentAt: Date, // set once the reminder email is sent, so it isn't sent twice
  },
  { _id: false },
)

const applicationSchema = new mongoose.Schema(
  {
    _id: idField('app'),
    user: { type: String, ref: 'User', required: true, index: true }, // the account it belongs to
    company: { type: String, required: true, trim: true },
    position: { type: String, required: true, trim: true },
    location: { type: String, default: '' },
    jobType: { type: String, default: '' },
    source: { type: String, default: '' }, // where the job was found, e.g. "linkedin" (utils/labels.js), '' when not set
    status: {
      type: String,
      enum: ['saved', 'applied', 'online-assessment', 'recruiter-screen', 'interview', 'offer', 'rejected'],
      default: 'applied',
    },
    dateApplied: { type: String, default: '' }, // "YYYY-MM-DD", empty while the job is only saved
    applyBy: { type: String, default: '' }, // "YYYY-MM-DD", the deadline to apply for a saved job
    applyByEventId: { type: String, default: null }, // the deadline event made for applyBy
    jobPostingUrl: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    recruiters: { type: [recruiterSchema], default: [] },
    resume: { type: mongoose.Schema.Types.Mixed, default: null }, // { fileName, url, uploadedAt } or null
    notes: { type: String, default: '' },
    archived: { type: Boolean, default: false },
    starred: { type: Boolean, default: false }, // starred favorites
    statusHistory: { type: [statusChangeSchema], default: [] },
    interviewRounds: { type: [interviewRoundSchema], default: [] }, // ARCHIVED: see interviewRoundSchema above
    activity: { type: [activityNoteSchema], default: [] }, // dated notes log
    offer: { type: offerSchema, default: null },
  },
  { timestamps: true, toJSON },
)

export const Application = mongoose.model('Application', applicationSchema)
