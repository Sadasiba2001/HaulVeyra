const LOCALE = 'en-US'
const SHORT_DISTANCE_MILES = 10

const numberFormatter = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 })
const integerFormatter = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })
const calendarDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

export interface ZonedTime {
  date: string
  time: string
  zone: string
}

export function formatMiles(miles: number): string {
  const formatter = miles < SHORT_DISTANCE_MILES ? numberFormatter : integerFormatter
  return `${formatter.format(miles)} mi`
}

export function formatPounds(pounds: number): string {
  return `${numberFormatter.format(pounds)} lb`
}

export function formatPercent(percent: number): string {
  return `${numberFormatter.format(percent)}%`
}

export function formatDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours > 0 ? `${hours}h ${String(minutes).padStart(2, '0')}m` : `${minutes}m`
}

export function formatCalendarDate(date: string): string {
  return calendarDateFormatter.format(new Date(`${date}T00:00:00Z`))
}

const zonedTimeFormatters = new Map<string, Intl.DateTimeFormat>()

function getZonedTimeFormatter(timeZone: string): Intl.DateTimeFormat {
  const existing = zonedTimeFormatters.get(timeZone)
  if (existing) return existing

  const formatter = new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  })
  zonedTimeFormatters.set(timeZone, formatter)
  return formatter
}

export function formatZonedTime(instant: Date | string, timeZone: string): ZonedTime {
  const parts = getZonedTimeFormatter(timeZone).formatToParts(new Date(instant))
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''

  return {
    date: `${read('month')} ${read('day')}`,
    time: `${read('hour')}:${read('minute')}`,
    zone: read('timeZoneName'),
  }
}

export function formatAddress(formattedAddress: string): string {
  return formattedAddress.replace(/, United States( of America)?$/, '')
}
