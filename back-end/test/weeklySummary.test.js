/*
 * Tests for building the weekly summary email (utils/weeklySummary.js).
 * Owner: Estifanos
 */
import { expect } from 'chai'
import { buildWeeklySummary } from '../utils/weeklySummary.js'

// A fixed Monday morning, so the tests don't depend on today's date
const NOW = new Date('2030-01-07T08:00')

const event = (date, title, time = '') => ({ date, time, title })
const application = (fields) => ({ company: 'Stripe', status: 'applied', archived: false, offer: null, ...fields })

describe('buildWeeklySummary', () => {
  it('lists the events in the next 7 days, soonest first, and leaves out the rest', () => {
    const summary = buildWeeklySummary({
      now: NOW,
      events: [
        event('2030-01-10', 'Figma deadline'),
        event('2030-01-08', 'Stripe interview', '14:00'),
        event('2030-01-06', 'Already happened'),
        event('2030-01-14', 'Next week'),
      ],
    })
    expect(summary.items.map((item) => item.title)).to.deep.equal(['Stripe interview', 'Figma deadline'])
    expect(summary.text).to.contain('- Tue, Jan 8 at 14:00: Stripe interview')
    expect(summary.text).to.contain('- Thu, Jan 10: Figma deadline')
  })

  it('includes offers that still need an answer this week, but not decided or archived ones', () => {
    const summary = buildWeeklySummary({
      now: NOW,
      applications: [
        application({ company: 'Stripe', offer: { respondBy: '2030-01-09', decision: 'pending' } }),
        application({ company: 'Figma', offer: { respondBy: '2030-01-09', decision: 'declined' } }),
        application({ company: 'Notion', archived: true, offer: { respondBy: '2030-01-09', decision: 'pending' } }),
      ],
    })
    expect(summary.items.map((item) => item.title)).to.deep.equal(['Respond to the Stripe offer'])
  })

  it('counts active applications and the ones applied to in the past week', () => {
    const summary = buildWeeklySummary({
      fullName: 'Alex Morgan',
      now: NOW,
      events: [event('2030-01-08', 'Stripe interview')],
      applications: [
        application({ dateApplied: '2030-01-03' }),
        application({ dateApplied: '2029-12-01' }),
        application({ status: 'rejected', dateApplied: '2030-01-05' }),
        application({ archived: true, dateApplied: '2029-11-01' }),
      ],
    })
    expect(summary.text).to.contain('Hi Alex Morgan,')
    expect(summary.text).to.contain('You have 2 active applications, and applied to 2 in the past week.')
    expect(summary.subject).to.equal('Your week ahead: 1 thing coming up')
  })

  it('returns null when nothing is coming up', () => {
    const summary = buildWeeklySummary({
      now: NOW,
      events: [event('2030-01-20', 'Later')],
      applications: [application({ dateApplied: '2030-01-03' })],
    })
    expect(summary).to.equal(null)
  })
})
