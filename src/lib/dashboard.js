import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { localDateKey, nextDates } from './hourly'
import { fields, glowScore, sampleEvent, solarBearing, rayPoint } from './model'

const defaultPlace = { name: '深圳 · 默认地点', latitude: 22.5431, longitude: 114.0579 }
const api = 'https://api.open-meteo.com/v1/forecast'
const clock = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
const dayNames = ['今天', '明天', '后天']
const compass = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北']

export function formatLocal(seconds, timezone, options = clock) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—'
  return new Intl.DateTimeFormat('zh-CN', { timeZone: timezone, ...options }).format(seconds * 1000)
}

export function isPlace(site) {
  return site && typeof site.name === 'string' && site.name.trim() &&
    Number.isFinite(site.latitude) && Math.abs(site.latitude) <= 90 &&
    Number.isFinite(site.longitude) && Math.abs(site.longitude) <= 180
}

function savedPlace() {
  try {
    const site = JSON.parse(localStorage.getItem('skyglow-place'))
    if (isPlace(site) && site.name !== '杭州 · 默认地点' && !site.name.startsWith('我的位置 · ')) return site
  } catch {}
  return defaultPlace
}

export async function getJson(url, params, signal) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (signal.aborted) abort()
  signal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, 12000)
  try {
    const response = await fetch(url + '?' + new URLSearchParams(params), { signal: controller.signal })
    if (!response.ok) throw new Error(String(response.status))
    return await response.json()
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
  }
}

function planRays(result, site) {
  const rays = new Map()
  for (const mode of ['sunrise', 'sunset']) {
    const instant = result.daily[mode][0]
    if (!Number.isFinite(instant) || instant <= 0) continue
    const bearing = solarBearing(instant, site.latitude, site.longitude)
    const points = [35, 100].map(km => ({ ...rayPoint(site, bearing, km), km, instant, clouds: [] }))
    rays.set(instant, { bearing, points })
  }
  return rays
}

async function loadRayClouds(result, signal) {
  const points = Array.from(result.rays.values()).flatMap(ray => ray.points)
  if (!points.length) return
  const response = await getJson(api, {
    latitude: points.map(p => p.latitude).join(','),
    longitude: points.map(p => p.longitude).join(','),
    hourly: fields.slice(0, 3).join(','), cell_selection: 'nearest',
    timezone: result.timezone, timeformat: 'unixtime', start_date: result.date, end_date: result.date
  }, signal)
  if (!Array.isArray(response)) return
  response.forEach((site, index) => {
    const point = points[Number.isInteger(site.location_id) ? site.location_id : index]
    if (!point || !Array.isArray(site.hourly?.time)) return
    const clouds = sampleEvent(site.hourly, point.instant).slice(0, 3)
    if (clouds.length === 3 && clouds.every(n => Number.isFinite(n) && n >= 0 && n <= 100)) {
      point.clouds = clouds
    }
  })
}

function emptyDay() {
  return { forecast: null, loading: false, rayLoading: false, error: '', updated: null }
}

export function useForecast() {
  const place = ref(savedPlace())
  const mode = ref('sunset')
  const day = ref(0)
  const firstDate = ref('')
  const timezone = ref('')
  const records = ref(dayNames.map(emptyDay))
  const requests = new Map()
  const dates = computed(() => nextDates(firstDate.value))
  const current = computed(() => records.value[day.value])
  const data = computed(() => current.value.forecast)

  const days = computed(() => dayNames.map((label, index) => {
    const record = records.value[index]
    const forecast = record.forecast
    const instant = forecast?.daily[mode.value][0]
    const ray = forecast?.rays.get(instant)
    const values = instant ? sampleEvent(forecast.hourly, instant) : []
    const dateKey = dates.value[index]
    return {
      label, instant, values, ray, dateKey, loaded: Boolean(forecast), loading: record.loading,
      date: dateKey ? dateKey.slice(5).replace('-', '/') : '—',
      time: formatLocal(instant, forecast?.timezone),
      score: glowScore(values, ray?.points),
      direction: ray ? compass[Math.round(ray.bearing / 45) % 8] : '',
      bearing: ray ? Math.round(ray.bearing) % 360 : null
    }
  }))
  const selected = computed(() => days.value[day.value])
  const phase = computed(() => mode.value === 'sunset' ? '日落' : '日出')
  const verdict = computed(() => {
    const score = selected.value.score
    if (score === null) return current.value.loading ? '正在读取预报' : '暂无评分'
    if (score >= 75) return '观赏条件佳'
    if (score >= 50) return '值得留意'
    if (score >= 25) return '观赏条件一般'
    return '观赏条件较弱'
  })

  function resetDays() {
    for (const controller of requests.values()) controller.abort()
    requests.clear()
    records.value = dayNames.map(emptyDay)
    day.value = 0
  }

  function updateCalendar() {
    if (!timezone.value) return false
    const today = localDateKey(Date.now() / 1000, timezone.value)
    if (today === firstDate.value) return false
    resetDays()
    firstDate.value = today
    return true
  }

  async function fetchDay(index) {
    if (requests.has(index)) return
    const requested = index === 0 ? null : dates.value[index]
    if (index !== 0 && !requested) return
    const record = records.value[index]
    const site = place.value
    const controller = new AbortController()
    requests.set(index, controller)
    const { signal } = controller
    record.loading = true
    record.error = ''
    try {
      const range = requested ? { start_date: requested, end_date: requested } : { forecast_days: 1 }
      const result = await getJson(api, {
        latitude: site.latitude, longitude: site.longitude, hourly: fields.join(','),
        daily: 'sunrise,sunset', timezone: 'auto', timeformat: 'unixtime', ...range
      }, signal)
      if (signal.aborted) return
      if (!result.hourly?.time?.length || !Number.isFinite(result.daily?.time?.[0]) ||
          !Array.isArray(result.daily.sunrise) || !Array.isArray(result.daily.sunset)) throw new Error()
      result.date = localDateKey(result.daily.time[0], result.timezone)
      if (requested && requested !== result.date) throw new Error('日期不符')
      if (!requested) {
        if (firstDate.value && firstDate.value !== result.date) {
          for (const i of [1, 2]) {
            requests.get(i)?.abort()
            requests.delete(i)
            records.value[i] = emptyDay()
          }
          day.value = 0
        }
        firstDate.value = result.date
        timezone.value = result.timezone
      }
      result.rays = planRays(result, site)
      record.forecast = result
      record.updated = Date.now() / 1000
      record.loading = false
      record.rayLoading = true
      try { localStorage.setItem('skyglow-place', JSON.stringify(site)) } catch {}
      try { await loadRayClouds(record.forecast, signal) } catch { /* Local readings remain usable. */ }
    } catch (reason) {
      if (!signal.aborted) record.error = reason.message === '429' ? '请求频繁，请稍后重试' : '天气连接失败，请重试'
    } finally {
      if (requests.get(index) === controller) requests.delete(index)
      if (!signal.aborted) {
        record.loading = false
        record.rayLoading = false
      }
    }
  }

  function selectDay(index) {
    updateCalendar()
    if (!Number.isInteger(index) || !dates.value[index]) return
    day.value = index
    if (!records.value[index].forecast) return fetchDay(index)
  }

  function refresh(next = place.value) {
    if (next.latitude !== place.value.latitude || next.longitude !== place.value.longitude) {
      resetDays()
      firstDate.value = ''
      timezone.value = ''
    } else updateCalendar()
    place.value = next
    return fetchDay(day.value)
  }
  function onVisibility() { if (!document.hidden && updateCalendar()) fetchDay(0) }
  onMounted(() => document.addEventListener('visibilitychange', onVisibility))
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibility)
    for (const controller of requests.values()) controller.abort()
  })
  return { place, data, mode, day, days, current, selected, phase, verdict, selectDay, refresh }
}
