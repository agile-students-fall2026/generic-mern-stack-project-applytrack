/*
 * EmailVerification: an open "confirm your email" link. Collection: emailverifications.
 * Routes: routes/auth.js and routes/users.js (Kumneger, #245)
 */
import mongoose from 'mongoose'

const emailVerificationSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true }, // the random part of the link
  user: { type: String, ref: 'User', required: true },
  // expires: 0 is a TTL index: MongoDB deletes the document by itself once this time has passed
  expiresAt: { type: Date, required: true, expires: 0 },
})

export const EmailVerification = mongoose.model('EmailVerification', emailVerificationSchema)
