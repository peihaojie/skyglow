import { fields } from './model'

const calendarOptions = { year: 'numeric', month: '2-digit', day: '2-digit' }

export function localDateKey(seconds, timezone) {
  return new Intl.DateTimeFormat('sv-SE', { ...calendarOptions, timeZone: timezone }).format(seconds * 1000)
}

export function nextDates(first) {
  if (!first) return []
  const date = new Date(first + 'T00:00:00Z')
  return Array.from({ length: 3 }, () => {
    const key = date.toISOString().slice(0, 10)
    date.setUTCDate(date.getUTCDate() + 1)
    return key
  })
}

export function periodHours(hourly, date, timezone, mode) {
  if (!hourly?.time?.length || !date) return []
  const calendar = new Intl.DateTimeFormat('sv-SE', { ...calendarOptions, timeZone: timezone })
  const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const samples = []
  hourly.time.forEach((time, index) => {
    if (!Number.isFinite(time) || calendar.format(time * 1000) !== date) return
    const label = clock.format(time * 1000)
    if (mode === 'sunrise' ? label > '12:00' : label < '12:00' || label > '23:00') return
    const values = fields.map(key => hourly[key]?.[index])
    samples.push({ time, label, values, clouds: values.slice(0, 3) })
  })
  return samples
}
