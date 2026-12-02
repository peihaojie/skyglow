<template>
  <SheetDialog ref="sheet" id="cities" title="选择观测地点" @closed="active = false">
    <div class="search-field">
      <SkyIcon name="search" />
      <component :is="'input'" id="query" type="search" :value="term" aria-label="城市名称或拼音"
                 placeholder="搜索城市、区县或拼音" autocomplete="off" enterkeyhint="search"
                 @input="term = $event.target.value" @compositionstart="composing = true"
                 @compositionend="finishComposition" />
      <SkyButton v-if="term" class="clear-input" aria-label="清空搜索" @click="clearSearch"><SkyIcon name="close" /></SkyButton>
    </div>
    <template v-if="!query">
      <div v-if="recent.length" class="city-group">
        <h3>最近选择</h3>
        <div class="place-chips">
          <SkyButton v-for="site in recent" :key="keyFor(site)" class="place-chip" @click="choose(site)">
            {{ shortName(site) }}
          </SkyButton>
        </div>
      </div>
      <div class="city-group">
        <h3>常用城市</h3>
        <div class="quick-cities">
          <SkyButton v-for="site in popular" :key="keyFor(site)" class="quick-city"
                     :class="{ current: isCurrent(site) }" @click="choose(site)">
            {{ shortName(site) }}<SkyIcon v-if="isCurrent(site)" name="check" />
          </SkyButton>
        </div>
      </div>
    </template>
    <template v-else>
      <p class="search-status" role="status">{{ status }}</p>
      <div class="search-results" id="results">
        <SkyButton v-for="site in results" :key="keyFor(site)" class="search-result" @click="choose(site)">
          <span class="result-pin"><SkyIcon name="pin" /></span>
          <span><strong>{{ shortName(site) }}</strong><small>{{ site.name.split(' · ').slice(1).join(' · ') }}</small></span>
          <SkyIcon v-if="isCurrent(site)" class="result-check" name="check" />
        </SkyButton>
      </div>
    </template>
  </SheetDialog>
</template>

<script setup>
import SkyButton from './SkyButton.vue'
import { computed, ref, watch } from 'vue'
import { cityDirectory } from '../lib/cities'
import { getJson, isPlace } from '../lib/dashboard'
import SheetDialog from './SheetDialog.vue'
import SkyIcon from './SkyIcon.vue'

const props = defineProps({ place: Object })
const emit = defineEmits(['select'])
const sheet = ref(null)
const active = ref(false)
const term = ref('')
const composing = ref(false)
const remote = ref([])
const searchState = ref('idle')
const normalize = value => value.toLowerCase().replace(/[’'\s-]/g, '')
const query = computed(() => normalize(term.value.trim()))
const shortName = site => site.name.split(' · ')[0]
const keyFor = site => site.latitude + ',' + site.longitude
const isCurrent = site => shortName(site) === shortName(props.place) &&
  Math.abs(site.latitude - props.place.latitude) < 0.1 && Math.abs(site.longitude - props.place.longitude) < 0.1

function fromDirectory([name, , city, province, latitude, longitude]) {
  return { name: [...new Set([name, city, province])].join(' · '), latitude, longitude }
}
const popular = ['深圳', '北京', '上海', '杭州', '成都', '厦门']
  .map(name => cityDirectory.find(row => row[0] === name && (row[2] === name || row[2] === name + '市')))
  .filter(Boolean).map(fromDirectory)
const recent = ref([])
try {
  const saved = JSON.parse(localStorage.getItem('skyglow-recent-places'))
  if (Array.isArray(saved)) recent.value = saved.filter(isPlace).slice(0, 4)
} catch {}

const local = computed(() => {
  const q = query.value
  if (!q) return []
  const matches = []
  for (const row of cityDirectory) {
    const [name, en, city, province] = row
    const roman = normalize(en)
    const aliases = [name, roman, city === name + '市' ? city : '', province + city + name, city + name]
    if (!aliases.some(alias => alias.startsWith(q))) continue
    const rank = aliases.includes(q) ? 0 : name.startsWith(q) || roman.startsWith(q) ? 1 : 2
    matches.push({ row, rank, isCity: city === name || city === name + '市' })
  }
  matches.sort((a, b) => a.rank - b.rank || Number(b.isCity) - Number(a.isCity) || a.row[0].length - b.row[0].length)
  return matches.slice(0, 8).map(match => fromDirectory(match.row))
})
const results = computed(() => {
  const sites = [...local.value]
  for (const site of remote.value) {
    if (!sites.some(p => keyFor(p) === keyFor(site) || (shortName(p) === shortName(site) &&
        Math.abs(p.latitude - site.latitude) < 0.2 && Math.abs(p.longitude - site.longitude) < 0.2))) sites.push(site)
  }
  return sites
})
const status = computed(() => {
  if (results.value.length) return '找到 ' + results.value.length + ' 个地点'
  if (composing.value || query.value.length < 2) return '请继续输入城市名或拼音'
  if (searchState.value === 'searching') return '正在查找其他地点…'
  if (searchState.value === 'error') return '在线搜索连接失败，可试试附近的城市名'
  return '没有匹配地点，试试拼音或附近城市'
})

watch([active, term, composing], ([isOpen, raw, ime], _, onCleanup) => {
  remote.value = []
  searchState.value = 'idle'
  if (!isOpen || ime || query.value.length < 2) return
  const controller = new AbortController()
  searchState.value = 'searching'
  const timer = setTimeout(async () => {
    try {
      const response = await getJson('https://geocoding-api.open-meteo.com/v1/search',
        { name: raw.trim(), language: 'zh', count: 7 }, controller.signal)
      if (controller.signal.aborted) return
      remote.value = (response.results || []).map(site => ({
        name: [...new Set([site.name, site.admin1, site.country].filter(Boolean))].join(' · '),
        latitude: site.latitude, longitude: site.longitude
      })).filter(isPlace)
      searchState.value = 'done'
    } catch { if (!controller.signal.aborted) searchState.value = 'error' }
  }, 250)
  onCleanup(() => { clearTimeout(timer); controller.abort() })
})
function finishComposition(event) {
  term.value = event.target.value
  composing.value = false
}
function clearSearch() {
  term.value = ''
  document.getElementById('query')?.focus()
}
function open() {
  term.value = ''
  composing.value = false
  active.value = true
  sheet.value.open()
}
function choose(site) {
  recent.value = [site, ...recent.value.filter(p => keyFor(p) !== keyFor(site))].slice(0, 4)
  try { localStorage.setItem('skyglow-recent-places', JSON.stringify(recent.value)) } catch {}
  sheet.value.close()
  emit('select', site)
}
defineExpose({ open })
</script>
