/*
 * Tests for utils/ids.js.
 */
import { expect } from 'chai'
import { newId, todayString } from '../utils/ids.js'

describe('utils/ids.js', () => {
  it('newId() adds the prefix and makes a different id each time', () => {
    const first = newId('app')
    expect(first).to.match(/^app-[0-9a-f]{8}$/)
    expect(newId('app')).to.not.equal(first)
  })

  it('todayString() returns the date as YYYY-MM-DD', () => {
    expect(todayString()).to.match(/^\d{4}-\d{2}-\d{2}$/)
  })
})
