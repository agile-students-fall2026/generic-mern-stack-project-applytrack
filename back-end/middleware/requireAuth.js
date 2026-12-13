/*
 * Runs before every private route (see app.js) and sets req.user to the logged-in user.  (#19)
 *
 * The browser sends the login token from sign up / log in in a header on every request:
 *   Authorization: Bearer <token>
 * No token, a fake or expired one, or one that was logged out (also by "log out of all devices") -> 401,
 * and the route never runs.
 *
 * req.user is the user's mongoose document from the database (models/User.js), so in a route:
 *   req.user.id                                    the user's id, e.g. to find their applications
 *   req.user.fullName = 'Sam'; await req.user.save()   change and save the account
 */
import { findUserForToken } from '../utils/auth.js'
import { httpError } from './errors.js'

/** The token from the "Authorization: Bearer <token>" header, or null. */
export function getTokenFromRequest(req) {
  const [type, token] = (req.get('Authorization') ?? '').split(' ')
  return type === 'Bearer' && token ? token : null
}

export async function requireAuth(req, res, next) {
  // null when the token doesn't work, or the account is gone (e.g. right after deleting it)
  const user = await findUserForToken(getTokenFromRequest(req))
  if (!user) throw httpError(401, 'Please log in to continue')
  req.user = user
  next()
}
