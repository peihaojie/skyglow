<template>
  <component :is="nativeButton" class="sky-button" :type="type" v-bind="$attrs"><slot /></component>
</template>

<script setup>
defineOptions({ inheritAttrs: false })
defineProps({ type: { type: String, default: 'button' } })
// The H5 compiler maps a literal button tag to uni-button.
const nativeButton = 'button'
</script>

<style>
:where(.sky-button) {
  all: unset;
  appearance: none;
  -webkit-appearance: none;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  font: inherit;
  color: inherit;
  line-height: 1.3;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: background-color .16s, color .16s, border-color .16s, transform .16s;
}
:where(.sky-button)::after { border: 0; }
:where(.sky-button:disabled) { cursor: default; }
:where(.sky-button:focus-visible) { outline: 2px solid var(--accent, currentColor); outline-offset: 3px; }
:where(.sky-button:active:enabled) { transform: translateY(1px); }
</style>
