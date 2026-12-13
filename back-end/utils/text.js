/*
 * Text helpers shared by the routes.
 */

/** Makes text easy to compare: no extra spaces and all lower case ("  Stripe  Inc " -> "stripe inc") */
export function normalize(text) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
}
