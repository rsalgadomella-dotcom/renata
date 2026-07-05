import { describe, it, expect } from 'vitest'
import { parseFechaSolo } from './fecha'

describe('parseFechaSolo', () => {
  it('parses a date-only string as UTC midnight on the exact calendar date, avoiding local-timezone off-by-one', () => {
    // Regression test: `new Date('2026-09-01')` parses as UTC midnight, which is
    // correct in isolation, but is fragile to rely on implicitly. Parsing the Y/M/D
    // components explicitly into Date.UTC guarantees the stored value always
    // represents the exact calendar date the encargado picked in the <input type="date">,
    // regardless of the server process's local timezone (e.g. Chile UTC-3/-4), and
    // guards against any future code accidentally introducing local-timezone parsing.
    const parsed = parseFechaSolo('2026-09-01')
    expect(parsed.toISOString()).toMatch(/^2026-09-01/)
    expect(parsed.getUTCFullYear()).toBe(2026)
    expect(parsed.getUTCMonth()).toBe(8) // 0-indexed: September
    expect(parsed.getUTCDate()).toBe(1)
    expect(parsed.getUTCHours()).toBe(0)
  })
})
