const SECONDS_PER_MINUTE = 60
const MINUTES_PER_HOUR = 60

const twoDigits = (value: number): string => String(value).padStart(2, '0')

/**
 * Writes a length of time the way a media player does. A media element reports its duration as
 * NaN until it has loaded and as Infinity for a stream, so both read as zero.
 * @param seconds The length in seconds
 * @returns `m:ss`, or `h:mm:ss` from one hour up
 */
export const formatClock = (seconds: number): string => {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const minutes = Math.floor(total / SECONDS_PER_MINUTE)
  const hours = Math.floor(minutes / MINUTES_PER_HOUR)
  const rest = twoDigits(total % SECONDS_PER_MINUTE)
  return hours > 0
    ? `${hours}:${twoDigits(minutes % MINUTES_PER_HOUR)}:${rest}`
    : `${minutes}:${rest}`
}
