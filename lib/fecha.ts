/**
 * Parses a date-only string (e.g. '2026-09-01', as produced by an
 * <input type="date">) into a Date representing midnight UTC on that exact
 * calendar date. Parsing the Y/M/D components explicitly into Date.UTC
 * avoids any ambiguity in how `new Date(string)` might behave across JS
 * engines, guaranteeing the stored value is unambiguous regardless of the
 * server process's local timezone.
 */
export function parseFechaSolo(fecha: string): Date {
  const [year, month, day] = fecha.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}
