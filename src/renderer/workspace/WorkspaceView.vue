<script>
let mapCreditsPresented = false;
</script>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue';
import { MAX_MAP_ZOOM, MIN_MAP_ZOOM, WEB_MERCATOR_LATITUDE } from '../../shared/mapArea.js';
import { looksLikeCoordinates, parseCoordinates, searchCities } from './citySearch.js';
import { mapLayers } from './mapStyle.js';
import { useMap } from './useMap.js';

const container = ref(null);
const query = ref('');
const results = ref([]);
const searchMessage = ref('');
const searching = ref(false);
const areaName = ref('');
const removeId = ref('');
const creditsOpen = ref(false);
const creditsControl = ref(null);
let creditsTimer;
const {
  regions, selected, activeRegion, progress, zoomLimit, coordinates, elevation, relief3d,
  ready, tilesReady, problem, visibleLayers, estimate, suggestDetail, setSource, setLayer, setRelief,
  showLocation, download, cancel, remove,
} = useMap(container);

const allCredits = [
  ['openfreemap', 'OpenFreeMap'], ['openmaptiles', '© OpenMapTiles'], ['osm', '© OpenStreetMap'],
  ['terrain', 'Рельеф Mapzen'], ['geonames', 'GeoNames'],
];

watch(tilesReady, loaded => {
  if (!loaded || mapCreditsPresented) return;
  mapCreditsPresented = true;
  creditsOpen.value = true;
  creditsTimer = setTimeout(() => {
    if (!creditsControl.value?.contains(document.activeElement)) creditsOpen.value = false;
  }, 5000);
});
onBeforeUnmount(() => clearTimeout(creditsTimer));

function setCredits(open) {
  mapCreditsPresented = true;
  clearTimeout(creditsTimer);
  creditsOpen.value = open;
}

function openResult(point, level) {
  if (Math.abs(point[1]) > WEB_MERCATOR_LATITUDE) {
    searchMessage.value = 'Карта охватывает широты до 85,05° к северу и югу.';
    return;
  }
  if (showLocation(point, level)) {
    results.value = [];
    searchMessage.value = '';
  } else {
    searchMessage.value = 'Точка за пределами сохранённого участка. Выберите другой участок или онлайн-карту.';
  }
}

async function search() {
  const value = query.value.trim();
  results.value = [];
  searchMessage.value = '';
  if (!value) return;
  const point = parseCoordinates(value);
  if (point) {
    openResult(point, 14);
    return;
  }
  if (looksLikeCoordinates(value)) {
    searchMessage.value = 'Проверьте координаты. Формат: широта, долгота (55.7558, 37.6173).';
    return;
  }
  searching.value = true;
  try {
    const matches = await searchCities(value);
    if (query.value.trim() !== value) return;
    results.value = matches;
    if (!results.value.length) searchMessage.value = 'Город не найден. Попробуйте другое название или введите координаты.';
  } catch {
    searchMessage.value = 'Не удалось прочитать справочник городов.';
  } finally {
    searching.value = false;
  }
}

async function saveArea() {
  const region = await download(areaName.value.trim() || `Участок ${coordinates.value}`);
  if (region) areaName.value = '';
}

async function removeArea(id) {
  removeId.value = '';
  await remove(id);
}

async function openCredit(id) {
  try {
    await window.spektrMap.openCredits(id);
  } catch {
    problem.value = 'Не удалось открыть страницу источника.';
  }
}
</script>

<template>
  <section class="page workspace-page" aria-labelledby="workspace-heading">
    <h1 id="workspace-heading" class="page-title">Рабочая область</h1>
    <div class="map-tools">
      <form class="map-search" role="search" aria-label="Поиск на карте" @submit.prevent="search">
        <label class="visually-hidden-input" for="map-search">Город или координаты</label>
        <input id="map-search" v-model="query" class="ui-select map-text-input" type="search"
          autocomplete="off" placeholder="Город или координаты" maxlength="120"
          @input="results = []; searchMessage = ''" @keydown.esc="results = []; searchMessage = ''" />
        <button class="ui-button action-button action-primary" type="submit" :disabled="!ready || searching">Найти</button>
        <div v-if="searchMessage || results.length" class="map-search-feedback">
          <p v-if="searchMessage" class="map-search-message" role="status">{{ searchMessage }}</p>
          <ul v-if="results.length" class="map-results" aria-label="Найденные города">
            <li v-for="result in results" :key="result.coordinates.join(',')">
              <button class="ui-button map-result" type="button" @click="openResult(result.coordinates)">
                {{ result.name }} <span>{{ result.detail }}</span>
              </button>
            </li>
          </ul>
        </div>
      </form>
      <label class="map-source">
        <span class="visually-hidden-input">Источник карты</span>
        <select class="ui-select" :value="selected" @change="setSource($event.target.value)">
          <option value="online">Онлайн-карта</option>
          <option v-for="region in regions" :key="region.id" :value="region.id">{{ region.name }}</option>
        </select>
      </label>
      <details class="map-disclosure" name="map-tools">
        <summary class="ui-button action-button">Слои</summary>
        <div class="map-drawer">
          <label v-for="layer in mapLayers" :key="layer.id" class="map-layer">
            <input type="checkbox" :checked="visibleLayers[layer.id]" @change="setLayer(layer.id, $event.target.checked)" />
            {{ layer.label }}
          </label>
          <label class="map-layer map-layer-terrain">
            <input type="checkbox" :checked="relief3d" @change="setRelief($event.target.checked)" />
            3D-рельеф
          </label>
        </div>
      </details>
      <details class="map-disclosure" name="map-tools" @toggle="event => { if (event.target.open && !progress) suggestDetail() }">
        <summary class="ui-button action-button">Офлайн-участки</summary>
        <div class="map-drawer map-offline">
          <form v-if="!activeRegion" class="map-download" @submit.prevent="saveArea">
            <p class="field-hint">Приблизьте нужный участок. Сохранится область, видимая на карте.</p>
            <label>
              Название участка
              <input v-model="areaName" class="ui-select map-text-input" maxlength="120" :disabled="!!progress" />
            </label>
            <label>
              Детализация
              <select v-model.number="zoomLimit" class="ui-select" :disabled="!!progress">
                <option v-for="level in MAX_MAP_ZOOM - MIN_MAP_ZOOM + 1" :key="level" :value="level + MIN_MAP_ZOOM - 1">
                  {{ level + MIN_MAP_ZOOM - 1 }}{{ level + MIN_MAP_ZOOM - 1 === MAX_MAP_ZOOM ? ' (максимум)' : '' }}
                </option>
              </select>
            </label>
            <p v-if="estimate.error" class="field-hint">{{ estimate.error }}</p>
            <div class="map-download-actions">
              <button class="ui-button action-button action-primary" type="submit" :disabled="!!progress || !ready || !estimate.count">
                Скачать участок
              </button>
              <span v-if="!progress && estimate.count" class="field-hint">Фрагментов: {{ estimate.count }}</span>
            </div>
          </form>
          <p v-else class="field-hint">Чтобы скачать новый участок, переключитесь на онлайн-карту.</p>
          <ul v-if="regions.length" class="map-saved">
            <li v-for="region in regions" :key="region.id">
              <button class="ui-button map-result" type="button" @click="setSource(region.id)">
                {{ region.name }} <span>{{ (region.bytes / 1e6).toLocaleString('ru', { maximumFractionDigits: 1 }) }} МБ</span>
              </button>
              <div v-if="removeId === region.id" class="map-download-actions">
                <button class="ui-button action-button" type="button" @click="removeArea(region.id)">Подтвердить удаление</button>
                <button class="ui-button action-button" type="button" @click="removeId = ''">Отмена</button>
              </div>
              <button v-else class="ui-button" type="button" :aria-label="'Удалить участок «' + region.name + '»'"
                @click="removeId = region.id">Удалить</button>
            </li>
          </ul>
        </div>
      </details>
    </div>
    <p v-if="problem" class="map-status" role="status">{{ problem }}</p>
    <div v-if="progress" class="map-progress">
      <progress :value="progress.done" :max="progress.total || 1" aria-label="Скачивание карты"></progress>
      <span>Скачано {{ progress.done }} из {{ progress.total }} фрагментов</span>
      <button class="ui-button action-button" type="button" @click="cancel">Отменить скачивание</button>
    </div>
    <div class="map-frame">
      <div ref="container" class="map-canvas" :data-map-ready="ready" :data-map-tiles="tilesReady" />
      <span v-if="elevation !== null" class="map-elevation">Высота {{ Math.round(elevation) }} м</span>
      <div ref="creditsControl" class="map-credits">
        <button class="ui-button map-credits-toggle" type="button" aria-label="Источники карты" title="Источники карты"
          :aria-expanded="creditsOpen" aria-controls="map-credits-list" @click="setCredits(!creditsOpen)">
          <span aria-hidden="true">ⓘ</span>
        </button>
        <div v-show="creditsOpen" id="map-credits-list" class="map-credits-list"
          @keydown.esc.stop="setCredits(false); creditsControl.querySelector('button').focus()">
          <button v-for="[id, title] in allCredits" :key="id" class="ui-button" type="button" @click="openCredit(id)">{{ title }}</button>
        </div>
      </div>
    </div>
  </section>
</template>
