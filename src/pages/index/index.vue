<template>
  <div class="skyglow" :data-mode="mode">
    <header class="site-header">
      <div class="wrap header-inner">
        <a class="brand" href="./" aria-label="云候，回到预报总览" @click.prevent="goTo('overview')">
          <img src="/static/assets/mark.svg" alt="" width="38" height="38" />
          <strong>云候</strong><span>Skyglow</span>
        </a>
        <nav class="section-nav" aria-label="页面导航">
          <SkyButton v-for="item in navigation" :key="item.id" class="nav-link"
                     :aria-current="activeSection === item.id ? 'location' : undefined" @click="goTo(item.id)">
            <SkyIcon :name="item.icon" /><span>{{ item.label }}</span>
          </SkyButton>
        </nav>
        <div class="header-actions">
          <SkyButton id="theme" class="icon-button theme-toggle" :aria-label="themeAction" :title="themeAction" @click="toggleTheme">
            <SkyIcon :name="light ? 'moon' : 'sun'" />
          </SkyButton>
          <SkyButton id="choose" class="location-button" aria-haspopup="dialog" :aria-label="'切换城市，当前' + place.name" @click="cities.open()">
            <SkyIcon name="pin" /><span>{{ city }}</span><SkyIcon name="chevron" />
          </SkyButton>
        </div>
      </div>
    </header>

    <main class="wrap">
      <section id="overview" class="overview" tabindex="-1" aria-labelledby="overview-title">
        <div class="page-heading">
          <div><h1 id="overview-title">火烧云预报</h1><p v-if="dateCaption" class="page-date">{{ dateCaption }}</p></div>
          <div class="period-switch" role="group" aria-label="预报时段">
            <i class="period-thumb" aria-hidden="true"></i>
            <SkyButton v-for="period in periods" :key="period.id" class="period-option" :data-mode="period.id"
                       :aria-pressed="mode === period.id" @click="mode = period.id">
              <SkyIcon :name="period.id" />{{ period.name }}
            </SkyButton>
          </div>
        </div>

        <div class="forecast-grid">
          <section class="hero" aria-labelledby="heroLabel" @pointerdown="swipeStart" @pointerup="swipeEnd" @pointercancel="swipe = null">
            <div class="hero-sky" aria-hidden="true">
              <img v-for="period in periods" :key="period.id" :class="{ visible: mode === period.id }"
                   :src="'./static/assets/' + period.id + '.jpg'" alt="" width="2172" height="724" draggable="false" />
            </div>
            <div class="hero-top">
              <span class="hero-location"><SkyIcon name="target" />{{ city }}</span>
              <span class="hero-coords num">{{ coords }}</span>
            </div>
            <div class="hero-reading">
              <div class="hero-title-line">
                <h2 id="heroLabel">{{ periodName }}观赏指数</h2>
                <SkyButton id="method" class="hero-help" aria-label="查看指数说明" title="指数说明" aria-haspopup="dialog" @click="method.open()">
                  <SkyIcon name="info" /><span>指数说明</span>
                </SkyButton>
              </div>
              <div class="score-line">
                <strong v-if="selected.score !== null" id="score" class="score-number num">{{ selected.score }}</strong>
                <strong v-else id="score" class="score-unavailable">{{ current.loading ? '读取中' : '暂无评分' }}</strong>
                <span v-if="selected.score !== null" class="score-scale num">/ 100</span>
              </div>
              <div class="score-caption">
                <span v-if="selected.score !== null" class="score-meter" aria-hidden="true"><i :style="{ width: selected.score + '%' }"></i></span>
                <span>{{ selected.score === null ? (current.loading ? '正在同步当地天气' : '当前缺少评分所需的天气数据') : verdict }}</span>
              </div>
            </div>
            <div class="hero-bottom">
              <div class="hero-fact"><SkyIcon :name="mode" /><span>{{ phase }}时刻<strong class="num">{{ selected.time }}</strong></span></div>
              <div class="hero-fact"><SkyIcon name="compass" /><span>观测方位<strong>{{ selected.direction || '—' }} <i v-if="selected.ray" class="num">{{ selected.bearing }}°</i></strong></span></div>
              <span class="art-credit"><SkyIcon name="image" />AI 天空示意</span>
            </div>
          </section>

          <section class="day-panel panel" aria-labelledby="days-title">
            <div class="day-panel-title">
              <div class="heading-pair"><SkyIcon name="calendar" /><h2 id="days-title">三日展望</h2></div>
              <span class="section-meta">当地时间</span>
            </div>
            <div id="days" role="group" aria-label="选择预报日期">
              <SkyButton v-for="(item, i) in days" :key="i" class="day-option" :aria-pressed="day === i"
                         :disabled="!item.dateKey" :aria-label="[item.label, item.date, item.loaded ? phase + item.time : '查看预报', item.score === null ? '' : item.score + '分'].filter(Boolean).join('，')" @click="selectDay(i)">
                <span class="day-symbol"><SkyIcon :name="mode" /></span>
                <span class="day-copy"><strong>{{ item.label }}</strong><small class="num">{{ item.date }}<span v-if="item.instant > 0" class="day-time"> · {{ item.time }}</span></small></span>
                <span v-if="!item.loaded && item.dateKey" class="day-prompt">{{ item.loading ? '读取中' : '查看' }}</span>
                <span v-else class="day-score num">{{ item.score ?? '—' }}<small>分</small></span>
              </SkyButton>
            </div>
            <div class="forecast-status" :class="{ 'has-error': current.error }">
              <span role="status"><i class="status-dot" :class="{ pending: current.loading || current.rayLoading }"></i>{{ status }}</span>
              <SkyButton id="retry" class="refresh-button" :disabled="current.loading || current.rayLoading" @click="refresh()">
                <SkyIcon name="refresh" :class="{ spinning: current.loading || current.rayLoading }" />{{ current.error ? '重试' : '刷新' }}
              </SkyButton>
            </div>
          </section>
        </div>
        <span class="sr-only" aria-live="polite">{{ city }}，{{ selected.label }}{{ periodName }}，{{ selected.score === null ? verdict : selected.score + ' 分，' + verdict }}</span>

        <section class="conditions" aria-labelledby="metrics-title">
          <div class="section-title">
            <div class="heading-pair"><span class="section-icon"><SkyIcon name="layers" /></span><h2 id="metrics-title">本地气象</h2></div>
            <SkyButton class="text-button" :aria-expanded="expanded" aria-controls="metrics" @click="expanded = !expanded">
              {{ expanded ? '收起指标' : '全部指标' }}<SkyIcon name="chevron" :class="{ flipped: expanded }" />
            </SkyButton>
          </div>
          <div id="metrics" class="metric-grid">
            <div v-for="item in visibleMetrics" :key="item.label" class="metric" :style="{ '--metric-color': item.color }">
              <div class="metric-heading"><SkyIcon :name="item.icon" /><span>{{ item.label }}</span></div>
              <div class="metric-value num"><strong>{{ item.value }}</strong><span>{{ item.unit }}</span></div>
            </div>
          </div>
        </section>
      </section>

      <CloudChart :hourly="data?.hourly" :date="data?.date" :mode="mode" :instant="selected.instant" :timezone="data?.timezone" :pending="current.loading" />
      <SamplingPanel :selected="selected" :place="place" :phase="phase" :light="light" :pending="current.loading" :ray-loading="current.rayLoading" />
    </main>

    <footer class="site-footer">
      <div class="wrap footer-inner">
        <div class="footer-brand"><img src="/static/assets/mark.svg" alt="" width="26" height="26" /><strong>云候</strong><span>© 2026 海色灏茫</span></div>
        <div class="source-links">
          <span>天气 <a href="https://open-meteo.com/">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></span>
          <span>地名 <a href="https://www.geonames.org/">GeoNames</a> · <a href="https://github.com/qwd/LocationList">和风天气</a></span>
          <span>地图 <a href="https://www.amap.com/">高德地图</a></span>
        </div>
        <p>指数根据天气模型估算，实际霞光受局地云层与地形影响。</p>
      </div>
    </footer>

    <CityPicker ref="cities" :place="place" @select="refresh" />
    <SheetDialog ref="method" id="about" title="指数如何计算">
      <div class="method-content">
        <p class="method-intro">观赏指数从 0 到 100 分。中高云能映出霞光，低云遮挡、降水和较差的能见度会拉低分数。</p>
        <h3>日出与日落时刻</h3>
        <p>使用太阳升落前后相邻两小时的预报插值。降水概率与最大阵风取该时刻所在的预报小时。</p>
        <h3>本地与沿途云层</h3>
        <p>云层得分取高云适宜度与中云适宜度 × 0.85 中的较大值。云量从 0% 到 55% 时，适宜度线性升至 1。55% 至 75% 保持为 1，此后线性降至 0.6。</p>
        <p>本地占 70%，沿太阳方位 35 与 100 公里处的平均得分占 30%。沿途低云和超过 60% 的中云会降低透光系数。缺少一个方向点时使用另一个，两点均缺失时仅用本地评分。</p>
        <h3>综合指数</h3>
        <p class="formula">100 × 综合云层得分 × 方向透光系数 × (1 − 0.8 × 低云比例) × (1 − 0.65 × 降水概率) × 能见度系数</p>
        <p>能见度在 0 到 20 公里之间时，系数从 0.4 线性升至 1，此后保持为 1。</p>
        <p class="method-note">权重为经验设定，尚待实地观测校准。天气模型网格无法完全反映局部云隙和山体遮挡。</p>
      </div>
    </SheetDialog>
  </div>
</template>

<script setup>
import SkyButton from '../../components/SkyButton.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { formatLocal, useForecast } from '../../lib/dashboard'
import SkyIcon from '../../components/SkyIcon.vue'
import SheetDialog from '../../components/SheetDialog.vue'
import CityPicker from '../../components/CityPicker.vue'
import CloudChart from '../../components/CloudChart.vue'
import SamplingPanel from '../../components/SamplingPanel.vue'

const periods = [{ id: 'sunrise', name: '朝霞' }, { id: 'sunset', name: '晚霞' }]
const navigation = [
  { id: 'overview', label: '预报总览', icon: 'overview' },
  { id: 'hourly', label: '逐小时云量', icon: 'chart' },
  { id: 'direction', label: '观测方位', icon: 'compass' }
]
const { data, place, mode, day, days, selected, phase, verdict, current, selectDay, refresh } = useForecast()
const cities = ref(null)
const method = ref(null)
const city = computed(() => place.value.name.split(' · ')[0])
const periodName = computed(() => mode.value === 'sunset' ? '晚霞' : '朝霞')
const dateCaption = computed(() => data.value ?
  formatLocal(data.value.daily.time[0], data.value.timezone, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }) : '')
const coords = computed(() => {
  const { latitude, longitude } = place.value
  return Math.abs(latitude).toFixed(2) + '°' + (latitude < 0 ? 'S' : 'N') + '  /  ' +
    Math.abs(longitude).toFixed(2) + '°' + (longitude < 0 ? 'W' : 'E')
})
const status = computed(() => {
  if (current.value.error) return current.value.error + (data.value ? ' · 显示上次预报' : '')
  if (current.value.loading) return '正在获取当地预报'
  if (current.value.rayLoading) return '正在更新沿途云量'
  return '当地 ' + formatLocal(current.value.updated, data.value?.timezone) + ' 更新'
})
const metrics = [
  ['高云量', '%', 'high', 'var(--high)'], ['中云量', '%', 'mid', 'var(--mid)'], ['低云量', '%', 'low', 'var(--low)'],
  ['小时降水概率', '%', 'rain', 'var(--rain)'], ['能见度', 'km', 'eye', 'var(--mint)'], ['气温', '°C', 'temperature', 'var(--gold)'],
  ['相对湿度', '%', 'drop', 'var(--rain)'], ['露点', '°C', 'temperature', 'var(--mint)'], ['10 米风速', 'km/h', 'wind', 'var(--low)'],
  ['小时最大阵风', 'km/h', 'wind', 'var(--mid)'], ['总云量', '%', 'layers', 'var(--high)'], ['海平面气压', 'hPa', 'gauge', 'var(--gold)']
]
const expanded = ref(false)
const visibleMetrics = computed(() => metrics.slice(0, expanded.value ? metrics.length : 6).map(([label, unit, icon, color], i) => {
  const n = selected.value.values[i]
  const value = !Number.isFinite(n) ? '—' : i === 4 ? (n / 1000).toFixed(1) : Math.round(n)
  return { label, unit, icon, color, value }
}))

const light = ref(document.documentElement.dataset.theme === 'light')
const themeAction = computed(() => light.value ? '切换到深色模式' : '切换到浅色模式')
function toggleTheme() {
  light.value = !light.value
  const theme = light.value ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light.value ? '#f5f6f8' : '#101114')
  try { localStorage.setItem('skyglow-theme', theme) } catch {}
}

let swipe = null
function swipeStart(event) {
  if (event.pointerType !== 'touch' || !event.isPrimary || event.target.closest('button') || !data.value) return
  swipe = { x: event.clientX, y: event.clientY, id: event.pointerId }
  event.currentTarget.setPointerCapture(event.pointerId)
}
function swipeEnd(event) {
  if (!swipe || event.pointerId !== swipe.id) return
  const dx = event.clientX - swipe.x
  const dy = event.clientY - swipe.y
  if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
    selectDay(Math.max(0, Math.min(2, day.value + (dx < 0 ? 1 : -1))))
  }
  swipe = null
}

const activeSection = ref('overview')
let frame = 0
let observer
function syncSection() {
  frame = 0
  const threshold = Math.min(160, window.innerHeight * 0.25)
  let active = 'overview'
  for (const item of navigation) {
    const target = document.getElementById(item.id)
    if (target && target.getBoundingClientRect().top <= threshold) active = item.id
  }
  if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) active = 'direction'
  activeSection.value = active
}
function scheduleSync() { if (!frame) frame = requestAnimationFrame(syncSection) }
function goTo(id) {
  const target = document.getElementById(id)
  if (!target) return
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  target.focus({ preventScroll: true })
  if (id === 'overview') window.scrollTo({ top: 0, behavior })
  else target.scrollIntoView({ block: 'start', behavior })
}
onMounted(() => {
  refresh()
  window.addEventListener('scroll', scheduleSync, { passive: true })
  window.addEventListener('resize', scheduleSync)
  observer = new ResizeObserver(scheduleSync)
  observer.observe(document.querySelector('.skyglow'))
  scheduleSync()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
  window.removeEventListener('scroll', scheduleSync)
  window.removeEventListener('resize', scheduleSync)
})
</script>
