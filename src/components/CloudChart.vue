<template>
  <section id="hourly" class="panel analysis-section" tabindex="-1" aria-labelledby="hour-title">
    <div class="section-title">
      <div class="heading-pair"><span class="section-icon"><SkyIcon name="chart" /></span><h2 id="hour-title">逐小时云量</h2></div>
      <span class="section-meta">{{ periodLabel }} · 当地时间</span>
    </div>
    <template v-if="hasReadings">
      <div class="chart-readout">
        <span class="readout-time"><SkyIcon name="time" />{{ current.label }}</span>
        <span v-for="(layer, index) in layers" :key="layer" class="series-key" :style="{ '--series': colors[index] }">
          <i></i>{{ layer }}<b>{{ percent(current.clouds[index]) }}</b>
        </span>
      </div>
      <div class="plot">
        <div ref="plot" class="plot-area" role="slider" tabindex="0" :aria-label="periodLabel + ' 逐小时云量'"
             aria-valuemin="0" :aria-valuemax="samples.length - 1" :aria-valuenow="cursor" :aria-valuetext="reading"
             @keydown="onKey" @pointerdown="pointerDown" @pointermove="pointerMove">
          <div v-for="tick in ticks" :key="tick" class="plot-gridline" :style="{ top: (100 - tick) + '%' }">
            <span>{{ tick }}%</span>
          </div>
          <svg class="series-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path v-for="(path, index) in paths" :key="index" :d="path" fill="none" :stroke="colors[index]"
                  stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <template v-for="(sample, i) in samples" :key="sample.time">
            <i v-for="point in plottedPoints(sample)" :key="point.layer" class="plot-point" aria-hidden="true"
               :style="{ left: x(sample.time) + '%', top: (100 - point.value) + '%', '--series': colors[point.layer] }"></i>
            <span class="plot-tick" :class="{ 'minor-tick': i % 3 !== 0 && i !== samples.length - 1 }"
                  :style="{ left: x(sample.time) + '%' }">{{ sample.label }}</span>
          </template>
          <div v-if="eventInPlot" class="event-marker" :class="{ 'near-start': x(instant) < 15, 'near-end': x(instant) > 85 }"
               :style="{ left: x(instant) + '%' }"><span>{{ mode === 'sunrise' ? '日出' : '日落' }} {{ formatLocal(instant, timezone) }}</span></div>
          <div class="plot-cursor" :style="{ left: x(current.time) + '%' }"></div>
          <i v-for="point in plottedPoints(current)" :key="point.layer" class="plot-point current" aria-hidden="true"
             :style="{ left: x(current.time) + '%', top: (100 - point.value) + '%', '--series': colors[point.layer] }"></i>
        </div>
      </div>
      <div class="plot-foot"><span>轻点或拖动图表查看各时刻云量</span></div>
      <div class="hour-details">
        <SkyButton class="table-disclosure" :aria-expanded="tableOpen" aria-controls="hour-table-wrap" @click="tableOpen = !tableOpen">
          逐小时气象数据<SkyIcon name="chevron" :class="{ flipped: tableOpen }" />
        </SkyButton>
        <div v-show="tableOpen" id="hour-table-wrap" class="table-scroll" tabindex="0" role="region" aria-label="逐小时气象表，可横向滚动">
          <table class="data-table hour-table">
            <thead><tr><th scope="col">气象要素</th><th v-for="s in samples" :key="s.time" scope="col">{{ s.label }}</th></tr></thead>
            <tbody><tr v-for="row in parameters" :key="row.key">
              <th scope="row">{{ row.label }} <small>{{ row.unit }}</small></th>
              <td v-for="s in samples" :key="s.time">{{ formatValue(s.values[row.index], row.key) }}</td>
            </tr></tbody>
          </table>
        </div>
      </div>
    </template>
    <div v-else class="empty-state"><SkyIcon name="layers" /><p>{{ pending ? '正在读取逐小时云量…' : '该时段暂无逐时数据' }}</p></div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { fields } from '../lib/model'
import { periodHours } from '../lib/hourly'
import { formatLocal } from '../lib/dashboard'
import SkyIcon from './SkyIcon.vue'
import SkyButton from './SkyButton.vue'

const props = defineProps({ hourly: Object, date: String, timezone: String, mode: String, instant: Number, pending: Boolean })
const layers = ['高云', '中云', '低云']
const colors = ['var(--high)', 'var(--mid)', 'var(--low)']
const ticks = [100, 75, 50, 25, 0]
const parameters = [
  ...layers.map((label, i) => ({ label, key: fields[i], unit: '%' })),
  { label: '降水概率', key: 'precipitation_probability', unit: '%' },
  { label: '能见度', key: 'visibility', unit: 'km' },
  { label: '气温', key: 'temperature_2m', unit: '°C' },
  { label: '湿度', key: 'relative_humidity_2m', unit: '%' },
  { label: '风速', key: 'wind_speed_10m', unit: 'km/h' },
  { label: '阵风', key: 'wind_gusts_10m', unit: 'km/h' }
].map(row => ({ ...row, index: fields.indexOf(row.key) }))

const periodLabel = computed(() => props.mode === 'sunrise' ? '朝霞 00:00–12:00' : '晚霞 12:00–23:00')
const samples = computed(() => periodHours(props.hourly, props.date, props.timezone, props.mode))
const hasReadings = computed(() => samples.value.some(sample => sample.values.some(Number.isFinite)))
const tableOpen = ref(false)
const plot = ref(null)
const cursor = ref(0)
function nearest(time) {
  let best = 0
  samples.value.forEach((s, i) => {
    if (Math.abs(s.time - time) < Math.abs(samples.value[best].time - time)) best = i
  })
  return best
}
watch(samples, () => { cursor.value = nearest(props.instant) }, { immediate: true })
const current = computed(() => samples.value[cursor.value])
const percent = value => Number.isFinite(value) ? Math.round(value) + '%' : '—'
const reading = computed(() => current.value ? [current.value.label, ...layers.map((s, i) => s + ' ' + percent(current.value.clouds[i]))].join('，') : '')
const extent = computed(() => [samples.value[0]?.time, samples.value.at(-1)?.time])
const eventInPlot = computed(() => Number.isFinite(props.instant) && props.instant >= extent.value[0] && props.instant <= extent.value[1])
function x(time) {
  const [start, end] = extent.value
  return start === end ? 50 : 100 * (time - start) / (end - start)
}
const paths = computed(() => layers.map((_, layer) => {
  let penDown = false
  const segments = []
  for (const sample of samples.value) {
    const value = sample.clouds[layer]
    if (Number.isFinite(value)) segments.push((penDown ? 'L' : 'M') + x(sample.time) + ' ' + (100 - value))
    penDown = Number.isFinite(value)
  }
  return segments.join(' ')
}))
function plottedPoints(sample) {
  return sample.clouds.map((value, layer) => ({ value, layer })).filter(point => Number.isFinite(point.value))
}
function seek(event) {
  const rect = plot.value.getBoundingClientRect()
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
  const [start, end] = extent.value
  cursor.value = nearest(start + (end - start) * ratio)
}
function pointerDown(event) {
  if (!event.isPrimary || event.button !== 0) return
  plot.value.setPointerCapture(event.pointerId)
  seek(event)
}
function pointerMove(event) {
  if (event.isPrimary && (event.pointerType === 'mouse' || plot.value.hasPointerCapture(event.pointerId))) seek(event)
}
function onKey(event) {
  const last = samples.value.length - 1
  const keys = { ArrowLeft: Math.max(0, cursor.value - 1), ArrowRight: Math.min(last, cursor.value + 1), Home: 0, End: last }
  if (Object.hasOwn(keys, event.key)) {
    event.preventDefault()
    cursor.value = keys[event.key]
  }
}
function formatValue(value, key) {
  if (!Number.isFinite(value)) return '—'
  return key === 'visibility' ? (value / 1000).toFixed(1) : Math.round(value)
}
</script>
