<template>
<div class="skyglow">
<header><div class="wrap head"><a class="brand" href="./"><i class="mark" aria-hidden="true">◒</i>云候 <small>SKYGLOW</small></a><div class="header-actions"><component :is="nativeButton" class="ui-control" id="theme" @click="toggleTheme"><span class="control-icon" aria-hidden="true">{{ light ? "◐" : "☀" }}</span>{{ light ? "深色" : "浅色" }}</component><component :is="nativeButton" class="ui-control" id="method" @click="openMethod"><span class="control-icon" aria-hidden="true">ⓘ</span>指数说明</component></div></div></header>
<main class="wrap"><div class="intro"><div><h1>火烧云预报</h1><span id="place">深圳 · 默认地点</span></div><div class="actions"><component :is="nativeButton" class="ui-control" id="choose" @click="openCities">切换城市</component></div></div>
<section class="hero" :class="{ morning: mode === 'sunrise' }"><div class="hero-photo">
<img :src="skyPhoto" width="2172" height="724" :alt="mode === 'sunrise' ? '朝霞全景示意图' : '晚霞全景示意图'" />
<span class="artnote">AI 天空示意图</span>
</div>
<div class="modes" role="group" aria-label="预报时段"><component :is="nativeButton" class="ui-control" data-mode="sunset" :aria-pressed="mode === 'sunset'" @click="selectMode('sunset')"><span aria-hidden="true">◒</span>晚霞</component><component :is="nativeButton" class="ui-control" data-mode="sunrise" :aria-pressed="mode === 'sunrise'" @click="selectMode('sunrise')"><span aria-hidden="true">☀</span>朝霞</component></div>
<div class="herotext"><div class="hero-meta"><span id="heroDate">当地预报</span><span id="heroTime" hidden></span></div><h2 id="heroLabel">晚霞指数</h2><div class="score"><strong id="score">—</strong><span>/ 100</span></div><b id="verdict">正在读取天气</b></div></section>
<p class="status" role="status"><span id="status"></span> <component :is="nativeButton" class="ui-control" id="retry" @click="refresh">刷新预报</component></p>
<div class="grid"><section class="panel"><h2>未来三天</h2><div id="days"></div></section><section class="panel"><h2>本地气象条件</h2><div id="metrics" class="metrics"></div><p id="event"></p></section></div>
<section class="panel wide"><h2>逐小时云量变化</h2><p id="hourCaption"></p><div id="hourly"></div></section>
<section class="panel wide"><h2 id="rayTitle">沿太阳方向看云</h2><p id="rayCaption"></p><div id="rayMap" aria-label="观测点与太阳方向取样地图" hidden></div><div id="direction"></div></section>
<footer class="credits">
  <div class="credit-heading"><strong>云候</strong><span>© 2026 海色灏茫</span></div>
  <div class="source-links">
    <div><span>天气预报</span><a href="https://open-meteo.com/">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></div>
    <div><span>地名索引</span><a href="https://www.geonames.org/">GeoNames</a> · <a href="https://github.com/qwd/LocationList">和风天气</a></div>
    <div><span>地图底图</span><a href="https://www.amap.com/">高德地图</a></div>
  </div>
  <p>火烧云指数由云候依据预报估算，表示观赏条件。天空配图为 AI 示意图。</p>
</footer></main>
<dialog id="cities"><component :is="nativeButton" class="ui-control close" aria-label="关闭">×</component><h2>选择观测地点</h2><component :is="nativeInput" type="search" id="query" autocomplete="off" placeholder="输入城市名或拼音" aria-label="城市名称" /><p id="searchStatus" role="status"></p><div id="results"></div></dialog>
<dialog id="about"><component :is="nativeButton" class="ui-control close" aria-label="关闭">×</component><h2>指数如何计算</h2><p>日出或日落时，中高云可能映出暖色，低云遮挡和降水则可能减弱霞光。页面用太阳升落前后相邻两小时的预报插值，估算当时的观赏条件。降水概率和最大阵风取该时刻所在的预报小时。</p><p>云层得分取高云适宜度和中云适宜度 × 0.85 中的较大值。云量从 0% 到 55% 时适宜度线性升至 1，55% 至 75% 保持为 1，此后线性降至 0.6。</p><p>沿当天太阳升落方位，在 35 和 100 公里处分别取样。综合云层得分由本地占 70%、方向点平均占 30%。方向低云和超过 60% 的中云还会降低透光系数。缺少一个点时采用另一个，两点均缺失时仅用本地评分。</p><p>指数 = 100 × 综合云层得分 × 方向透光系数 × (1 − 0.8 × 低云比例) × (1 − 0.65 × 降水概率) × 能见度系数。能见度从 0 到 20 公里时，系数由 0.4 线性升至 1，此后保持为 1。</p><p>分数越高，预报条件越有利。权重为经验设定，尚未通过实地观测校准。方向云量来自天气模型网格，局部云隙和山体遮挡仍会影响实际观感。</p></dialog>
</div>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { startForecast } from '../../lib/dashboard'

const nativeButton = 'button'
const nativeInput = 'input'
const mode = ref('sunset')
const skyPhoto = computed(() => './static/assets/' + mode.value + '.jpg')
const light = ref(false)
function toggleTheme() {
  light.value = !light.value
  document.documentElement.dataset.theme = light.value ? 'light' : 'dark'
  dashboard?.updateTheme()
  try { localStorage.setItem('skyglow-theme', document.documentElement.dataset.theme) } catch {}
}
let dashboard
onMounted(() => {
  try { light.value = localStorage.getItem('skyglow-theme') === 'light' } catch {}
  document.documentElement.dataset.theme = light.value ? 'light' : 'dark'

  dashboard = startForecast()
})
function selectMode(value) {
  mode.value = value
  dashboard?.selectMode(value)
}
function openCities() { dashboard?.openCities() }
function openMethod() { dashboard?.openMethod() }
function refresh() { dashboard?.refresh() }
</script>
