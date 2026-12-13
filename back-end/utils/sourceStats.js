/*
 * Response rate for each source, for the Statistics page (#240).
 * Owner: Kumneger
 */
import { SOURCE_LABELS } from './labels.js'

/**
 * How many applications came from each source and how many got a response (moved past "applied").
 * Sources are in the order of SOURCE_LABELS; applications with no source (or one we don't know) are
 * grouped under "none". Sources with no applications are left out.
 * Pass applications that were applied to (not saved ones), like the other statistics.
 *
 * e.g. { linkedin: { total: 4, responded: 3, responseRate: 75 }, none: { total: 2, responded: 0, responseRate: 0 } }
 */
export function responseRateBySource(applications) {
  const groups = {}
  for (const application of applications) {
    const source = Object.hasOwn(SOURCE_LABELS, application.source) ? application.source : 'none'
    groups[source] ??= { total: 0, responded: 0 }
    groups[source].total += 1
    if (application.status !== 'applied') groups[source].responded += 1
  }

  const result = {}
  for (const source of [...Object.keys(SOURCE_LABELS), 'none']) {
    const group = groups[source]
    if (!group) continue
    result[source] = { ...group, responseRate: Math.round((group.responded / group.total) * 100) }
  }
  return result
}
