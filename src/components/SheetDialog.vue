<template>
  <dialog ref="dialog" :id="id" class="sheet" :aria-labelledby="id + '-title'"
          :style="{ '--pull': pull + 'px' }" @click="backdropClick" @close="closed">
    <div class="sheet-grip" aria-hidden="true" @pointerdown="startDrag" @pointermove="moveDrag"
         @pointerup="endDrag" @pointercancel="resetDrag"><i></i></div>
    <div class="sheet-header">
      <h2 :id="id + '-title'" tabindex="-1">{{ title }}</h2>
      <SkyButton class="icon-button" aria-label="关闭" @click="close"><SkyIcon name="close" /></SkyButton>
    </div>
    <div class="sheet-body"><slot /></div>
  </dialog>
</template>

<script setup>
import SkyButton from './SkyButton.vue'
import { ref } from 'vue'
import SkyIcon from './SkyIcon.vue'

defineProps({ id: String, title: String })
const emit = defineEmits(['closed'])
const dialog = ref(null)
const pull = ref(0)
let origin = null
let opener

function open() {
  if (dialog.value.open) return
  opener = document.activeElement
  dialog.value.showModal()
  const input = window.matchMedia('(min-width: 701px)').matches && dialog.value.querySelector('input')
  const focusTarget = input || dialog.value.querySelector('h2')
  focusTarget.focus({ preventScroll: true })
}
function close() { dialog.value?.close() }
function closed() {
  resetDrag()
  if (opener?.isConnected) opener.focus({ preventScroll: true })
  emit('closed')
}
function backdropClick(event) {
  if (event.target !== dialog.value) return
  const rect = dialog.value.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close()
}
function startDrag(event) {
  origin = event.clientY
  event.currentTarget.setPointerCapture(event.pointerId)
}
function moveDrag(event) {
  if (origin !== null) pull.value = Math.max(0, event.clientY - origin)
}
function endDrag() {
  if (pull.value > 65) close()
  resetDrag()
}
function resetDrag() { origin = null; pull.value = 0 }
defineExpose({ open, close })
</script>
