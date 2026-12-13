/*
 * Helpers for accounts and logging in: password hashing, login tokens and finding users.
 */
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { LoggedOutToken, User } from '../models/index.js'

const HASH_ROUNDS = 10 // how much work bcrypt does per hash; 10 is the usual default
const TOKEN_LIFETIME = '7d' // how long you stay logged in

// The secret that signs login tokens. It must come from .env so nobody can make their own tokens.
function getTokenSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is missing from .env')
  return 'development-only-secret' // fine on your own computer; never used once deployed
}

/** Scramble a password so it can be stored. The original can't be recovered from the hash. */
export function hashPassword(password) {
  return bcrypt.hash(password, HASH_ROUNDS)
}

/** True if `password` is the one that produced `hash`. */
export function passwordMatches(password, hash) {
  return bcrypt.compare(password, hash)
}

/** Emails are compared without caring about upper/lower case or spaces around them. */
export function normalizeEmail(email) {
  return String(email ?? '')
    .trim()
    .toLowerCase()
}

/** The user with this email, or null. The User model saves emails in lower case, so this ignores case. */
export function findUserByEmail(email) {
  return User.findOne({ email: normalizeEmail(email) })
}

/**
 * A login token: a signed note saying "this is user X", valid for TOKEN_LIFETIME.
 * The browser sends it back with every request (see middleware/requireAuth.js).
 */
export function createToken(user) {
  // jwtid makes every token different, so logging out one session can't end another.
  // version is the account's sessionVersion, so "log out of all devices" can end every token at once (#235).
  return jwt.sign({ userId: user.id, version: user.sessionVersion ?? 0 }, getTokenSecret(), {
    expiresIn: TOKEN_LIFETIME,
    jwtid: crypto.randomUUID(),
  })
}

/** What's inside a valid token, { userId, version }, or null if the token is fake, changed, expired or logged out. */
async function readPayload(token) {
  if (!token) return null
  let payload
  try {
    payload = jwt.verify(token, getTokenSecret())
  } catch {
    return null
  }
  if (await LoggedOutToken.exists({ token })) return null
  return payload
}

/** The user id inside a token, or null if the token is fake, changed, expired or logged out. */
export async function readToken(token) {
  return (await readPayload(token))?.userId ?? null
}

/**
 * The logged-in user for a token, or null. Also null when the account is gone, or when the token was made
 * before the user logged out of all devices (tokens from before #235 have no version, which counts as 0).
 */
export async function findUserForToken(token) {
  const payload = await readPayload(token)
  const user = payload && (await User.findById(payload.userId))
  if (!user || (payload.version ?? 0) !== user.sessionVersion) return null
  return user
}

/** Log out every device: every token made so far stops working, because its version is now out of date (#235). */
export async function endAllSessions(user) {
  user.sessionVersion += 1
  await user.save()
}

/**
 * Stop a token from working (log out). It's kept in the database until it would have expired
 * anyway; then MongoDB deletes it by itself (see models/LoggedOutToken.js).
 */
export async function logOutToken(token) {
  if (!(await readToken(token))) return // missing, fake, expired or already logged out
  const { exp } = jwt.decode(token)
  await LoggedOutToken.create({ token, expiresAt: new Date(exp * 1000) })
}
