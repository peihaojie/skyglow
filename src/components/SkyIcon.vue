<template>
  <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"
       aria-hidden="true" focusable="false">
    <path :d="paths[name]" />
  </svg>
</template>

<script setup>
defineProps({ name: { type: String, required: true } })
const paths = {
  sunrise: 'M2 17h20M5 21h14M6.7 17a5.3 5.3 0 0 1 10.6 0M12 9V2m-3 3 3-3 3 3M4.1 10.4l1.8 1.7m14-1.7-1.8 1.7',
  sunset: 'M2 17h20M5 21h14M6.7 17a5.3 5.3 0 0 1 10.6 0M12 2v7m-3-3 3 3 3-3M4.1 10.4l1.8 1.7m14-1.7-1.8 1.7',
  overview: 'M3 4h8v9H3zM15 4h6v5h-6zM15 13h6v7h-6zM3 17h8v3H3z',
  chart: 'M3 4v16h18M6 15l4-5 4 2 6-7',
  compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-5-4-2.3 5.7L8 16l2.3-5.7L16 8Z',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Zm-4.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  target: 'M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM12 2v4m0 12v4M2 12h4m12 0h4m-9.9 0h.01',
  calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 3v4m8-4v4M4 10h16m-12 4h2m3 0h1',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4',
  moon: 'M20.6 14A8.9 8.9 0 0 1 10 3.4a9 9 0 1 0 10.6 10.6Z',
  chevron: 'm7 10 5 5 5-5',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 4v-4m0-4h.01',
  refresh: 'M20 5v5h-5M4 19v-5h5M5.5 9a7 7 0 0 1 11.8-3L20 9m-1.5 6a7 7 0 0 1-11.8 3L4 15',
  search: 'M16.5 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Zm-1.7 4.8 5.2 5.2',
  close: 'm6 6 12 12m0-12L6 18',
  high: 'M6 15a3.5 3.5 0 1 1 1.3-6.8 5.2 5.2 0 0 1 9.9 1.4A2.8 2.8 0 1 1 18 15H6Zm-1 4h14',
  mid: 'M5.5 14a3 3 0 1 1 1-5.8 4.7 4.7 0 0 1 9-.2 3 3 0 1 1 1 6H5.5ZM7 18h13m-9 3h6',
  low: 'M4 13a3 3 0 0 1 2.5-4.8 4.9 4.9 0 0 1 9.3-.3 3.6 3.6 0 0 1 4.6 5.1M3 16h18M6 20h12',
  rain: 'M5.5 14a3.6 3.6 0 1 1 1.3-7 5 5 0 0 1 9.6.6 3.2 3.2 0 1 1 .6 6.4M8 16l-1 3m6-4-1 3m6-2-1 3',
  eye: 'M2 12s3.9-6.5 10-6.5S22 12 22 12s-3.9 6.5-10 6.5S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  temperature: 'M10 14.5V5a2.5 2.5 0 0 1 5 0v9.5a4.5 4.5 0 1 1-5 0Zm2.5 3.8V10M17.5 6h2m-2 4h2',
  drop: 'M12 2s-7 8.2-7 13a7 7 0 0 0 14 0c0-4.8-7-13-7-13Zm-3 13a3 3 0 0 0 3 3',
  wind: 'M3 9h12a3 3 0 1 0-3-3M2 13h16a3 3 0 1 0 0-6m-13 10h7a2.5 2.5 0 1 1-2.5 2.5',
  gauge: 'M4.6 18a9 9 0 1 1 14.8 0H4.6Zm7.4-5 4-5',
  layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5',
  image: 'M4 5h16v14H4zM5 17l5-6 4 4 2-2 4 4M16 9h.01',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2',
  check: 'm5 12 4 4L19 6'
}
</script>
