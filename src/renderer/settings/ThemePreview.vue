<script setup lang="ts">
import type { Settings } from '../api/types.ts';
defineProps<{ theme: Settings['theme'] }>();
</script>

<template>
  <div class="appearance-preview" :data-theme="theme" aria-hidden="true">
    <svg class="appearance-panorama" viewBox="0 0 1000 380" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="appearance-sky" x2=".9" y2=".8">
          <stop class="aurora-sky" />
          <stop offset=".58" class="aurora-mist" />
          <stop offset="1" class="aurora-blush" />
        </linearGradient>
        <linearGradient id="appearance-swell" x1=".82" y1="0" x2=".2" y2=".94">
          <stop class="aurora-glint" />
          <stop offset=".28" class="aurora-orchid" />
          <stop offset=".68" class="aurora-violet" />
          <stop offset="1" class="aurora-midnight" />
        </linearGradient>
        <linearGradient id="appearance-ribbon" x1=".25" y1=".08" x2=".73" y2="1">
          <stop class="aurora-blush" />
          <stop offset=".25" class="aurora-glint" />
          <stop offset=".5" class="aurora-periwinkle" />
          <stop offset="1" class="aurora-cobalt" />
        </linearGradient>
        <linearGradient id="appearance-foreground" x1=".03" y1=".85" x2=".96" y2=".08">
          <stop class="aurora-cobalt" />
          <stop offset=".54" class="aurora-midnight" />
          <stop offset=".86" class="aurora-violet" />
          <stop offset="1" class="aurora-orchid" />
        </linearGradient>
        <radialGradient id="appearance-afterglow" cx=".94" cy=".04" r=".42">
          <stop class="aurora-coral" stop-opacity=".85" />
          <stop offset="1" class="aurora-coral" stop-opacity="0" />
        </radialGradient>
      </defs>
      <rect width="1000" height="380" fill="url(#appearance-sky)" />
      <g class="appearance-waves">
        <path d="M-80 37C59 44 157 205 329 196 507 187 562 66 746 48 914 31 964 7 1080-64V420H-80Z"
          fill="url(#appearance-swell)" />
        <path d="M-90 256C78 359 237 354 382 282 530 208 600 86 775 102 914 115 995 66 1080 0V420H-90Z"
          fill="url(#appearance-ribbon)" />
        <path d="M-80 335C119 414 284 350 419 321 591 284 708 328 866 219 953 159 1000 78 1080 53V420H-80Z"
          fill="url(#appearance-foreground)" />
      </g>
      <rect width="1000" height="380" fill="url(#appearance-afterglow)" />
    </svg>
    <div class="appearance-window">
      <div class="appearance-window-rail"></div>
      <div class="appearance-window-stage">
        <div class="appearance-lens"></div>
      </div>
    </div>
  </div>
</template>
