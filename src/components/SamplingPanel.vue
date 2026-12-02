<template>
  <section id="direction" class="panel analysis-section" tabindex="-1" aria-labelledby="direction-title">
    <div class="section-title">
      <div class="heading-pair"><span class="section-icon"><SkyIcon name="compass" /></span><h2 id="direction-title">观测方位</h2></div>
      <span v-if="selected.ray" class="section-meta">{{ phase }}方向 · {{ selected.direction }} {{ selected.bearing }}°</span>
    </div>
    <div v-if="selected.ray" class="sampling-layout">
      <div id="rayMap" class="map-frame">
        <svg class="bearing-diagram" viewBox="0 0 400 266" role="img" :aria-label="phase + '取样方位示意图，正北朝上'">
          <g class="compass-grid" fill="none">
            <circle cx="200" cy="133" r="101" /><circle cx="200" cy="133" r="67" /><circle cx="200" cy="133" r="35.35" />
            <path d="M200 27v212M94 133h212M129 62l142 142M129 204 271 62" stroke-dasharray="2 5" />
          </g>
          <g class="compass-letters" text-anchor="middle">
            <component :is="'text'" x="200" y="22">N</component><component :is="'text'" x="200" y="254">S</component>
            <component :is="'text'" x="82" y="138">W</component><component :is="'text'" x="318" y="138">E</component>
          </g>
          <line x1="200" y1="133" :x2="points[2].x" :y2="points[2].y" class="bearing-ray" />
          <g v-for="p in points" :key="p.name">
            <circle :cx="p.x" :cy="p.y" :r="p.km ? 4.5 : 6" class="bearing-point" />
            <component :is="'text'" :x="p.x + p.dx" :y="p.y + p.dy" :text-anchor="p.anchor" class="bearing-label">{{ p.name }}</component>
          </g>
        </svg>
        <span class="map-caption">方位示意</span>
        <div ref="host" class="native-map" :class="{ ready: mapReady }" :aria-hidden="!mapReady"></div>
      </div>
      <div class="sample-readings">
        <h3>沿途云层</h3>
        <p class="sample-lead">从{{ shortPlace }}朝{{ selected.direction }}，对照三个位置的云量。</p>
        <table class="data-table sample-table" aria-label="沿途取样点的云层覆盖率">
          <thead><tr><th scope="col">云层</th><th scope="col">观测点</th><th scope="col">35 km</th><th scope="col">100 km</th></tr></thead>
          <tbody><tr v-for="(label, i) in layers" :key="label">
            <th scope="row"><i class="layer-dot" :style="{ '--series': colors[i] }"></i>{{ label }}</th>
            <td v-for="(reading, j) in readings" :key="j">{{ percent(reading[i]) }}</td>
          </tr></tbody>
        </table>
        <p class="sample-note"><SkyIcon name="info" /><span>{{ note }}</span></p>
      </div>
    </div>
    <div v-else class="empty-state"><SkyIcon name="compass" /><p>{{ pending ? '正在读取太阳方位…' : '该时段暂无太阳方位预报' }}</p></div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { amapCoords, loadAmap } from '../lib/amap'
import SkyIcon from './SkyIcon.vue'

const props = defineProps({ selected: Object, place: Object, phase: String, light: Boolean, pending: Boolean, rayLoading: Boolean })
const layers = ['高云', '中云', '低云']
const colors = ['var(--high)', 'var(--mid)', 'var(--low)']
const names = ['观测点', '35 km', '100 km']
const shortPlace = computed(() => props.place.name.split(' · ')[0])
const percent = n => Number.isFinite(n) ? Math.round(n) + '%' : '—'
const readings = computed(() => [props.selected.values, ...(props.selected.ray?.points || []).map(p => p.clouds)])
const points = computed(() => {
  if (!props.selected.ray) return []
  const angle = props.selected.ray.bearing * Math.PI / 180
  const east = Math.sin(angle) >= 0
  return [0, 35, 100].map((km, i) => ({
    name: names[i], km, x: 200 + 1.01 * km * Math.sin(angle), y: 133 - 1.01 * km * Math.cos(angle),
    dx: (i ? 1 : -1) * (east ? 10 : -10), dy: i === 1 ? 20 : -10, anchor: Boolean(i) === east ? 'start' : 'end'
  }))
})
const note = computed(() => {
  const sites = props.selected.ray?.points.filter(p => p.clouds.length) || []
  if (!sites.length) return props.rayLoading ? '正在加载沿途云量，暂按本地条件估算。' : '沿途云量缺测，当前指数仅使用本地预报。'
  const low = Math.max(...sites.map(p => p.clouds[2]))
  const upper = Math.max(...sites.map(p => Math.max(p.clouds[0], p.clouds[1])))
  const shade = low < 20 ? '沿途低云较少，地平线遮挡风险较低。' : low >= 60 ? '至少一处低云较多，可能遮挡近地平线霞光。' : '沿途有部分低云，地平线附近可能受遮挡。'
  return (sites.length === 1 ? '仅一个方向点有预报。' : '') + shade +
    (upper < 15 ? '沿途中高云很少，能被染亮的云层有限。' : '中高云有机会映出霞光，还需结合本地云量和能见度。')
})

const host = ref(null)
const mapReady = ref(false)
const coordinates = computed(() => props.selected.ray ? [props.place, ...props.selected.ray.points].map(amapCoords) : [])
const styleName = computed(() => 'amap://styles/' + (props.light ? 'whitesmoke' : 'dark'))
const lineStyle = computed(() => props.light ? { strokeColor: '#aa4720', outlineColor: '#fff7ef' } : { strokeColor: '#ffae79', outlineColor: '#4c332c' })
const mapLabels = computed(() => readings.value.map((reading, i) => {
  const north = props.selected.ray?.points[1].latitude > props.place.latitude
  const direction = i === 1 ? 'top' : (i === 0 ? !north : north) ? 'bottom' : 'top'
  const levels = layers.map((label, j) => '<span>' + label + '<b>' + percent(reading[j]) + '</b></span>').join('')
  const info = i && !reading.length ? (props.rayLoading ? '云量加载中…' : '云量缺测') : levels
  return { direction, content: '<div class="mapCloud"><strong>' + names[i] + '</strong>' + info + '</div>' }
}))
let nativeMap, rayLine, markers = []
watch([host, coordinates], async ([element, coords], _, onCleanup) => {
  if (!element || !coords.length || !import.meta.env.VITE_AMAP_WEB_KEY) return
  let cancelled = false
  onCleanup(() => {
    cancelled = true
    mapReady.value = false
    markers = []
    rayLine = null
    nativeMap?.destroy()
    nativeMap = null
  })
  try {
    const api = await loadAmap()
    if (cancelled) return
    nativeMap = new api.Map(element, { viewMode: '2D', mapStyle: styleName.value, center: coords[0], zoom: 8, scrollWheel: false, resizeEnable: true })
    nativeMap.on('complete', () => { if (!cancelled) mapReady.value = true })
    markers = coords.map((position, i) => new api.Marker({
      position, anchor: 'center', label: mapLabels.value[i],
      content: '<div class="sample-pin">' + ['起', '近', '远'][i] + '</div>'
    }))
    rayLine = new api.Polyline({ path: coords, ...lineStyle.value, strokeWeight: 3,
      strokeStyle: 'dashed', strokeDasharray: [4, 3], isOutline: true, borderWeight: 1 })
    nativeMap.add([rayLine, ...markers])
    nativeMap.setFitView(markers, true, [94, 50, 82, 50])
  } catch { /* The bearing diagram is available while the map service is unavailable. */ }
}, { flush: 'post' })
watch(mapLabels, labels => markers.forEach((marker, i) => marker.setLabel(labels[i])))
watch(styleName, style => { nativeMap?.setMapStyle(style); rayLine?.setOptions(lineStyle.value) })
</script>
