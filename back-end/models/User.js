/*
 * User: one account. Collection: users.
 * Routes: routes/auth.js and routes/users.js (Kumneger, Estifanos for notification settings)
 */
import mongoose from 'mongoose'
import { idField, toJSON } from './shared.js'

const notificationSettingsSchema = new mongoose.Schema(
  {
    deadlineReminders: { type: Boolean, default: true },
    interviewReminders: { type: Boolean, default: true },
    followUpReminders: { type: Boolean, default: true },
    weeklySummary: { type: Boolean, default: false }, // weekly summary email, off until the user turns it on
    defaultReminder: { type: String, default: '1-day' },
  },
  { _id: false },
)

const userSchema = new mongoose.Schema(
  {
    _id: idField('user'),
    fullName: { type: String, required: true, trim: true },
    // Saved in lower case, so "Sam@Example.com" and "sam@example.com" are the same account.
    // unique: MongoDB itself refuses a second account with the same email.
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true }, // bcrypt hash, never the password itself
    // False from sign up until the user opens the link we email them (#245). Accounts made before that
    // (and the demo account) don't have it in the database, so they read as true: already verified.
    emailVerified: { type: Boolean, default: true },
    avatarUrl: { type: String, default: '' },
    notificationSettings: { type: notificationSettingsSchema, default: () => ({}) },
    lastWeeklySummaryAt: { type: Date, default: null }, // when the weekly summary email was last sent
    // Goes up by 1 to log out every device: login tokens carry the version they were made with,
    // and requireAuth only accepts the current one (#235)
    sessionVersion: { type: Number, default: 0 },
  },
  {
    timestamps: true, // adds createdAt and updatedAt
    // Never send the password hash to the browser, even if a route sends the whole user
    toJSON: {
      ...toJSON,
      transform: (doc, json) => {
        const { passwordHash: _hidden, ...safe } = toJSON.transform(doc, json)
        return safe
      },
    },
  },
)

export const User = mongoose.model('User', userSchema)
