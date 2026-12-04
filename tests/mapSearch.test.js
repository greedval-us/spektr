import assert from 'node:assert/strict';
import test from 'node:test';
import { looksLikeCoordinates, parseCoordinates, searchCities } from '../src/renderer/workspace/citySearch.js';

test('decimal coordinate input uses latitude first and yields map longitude first', () => {
  assert.deepEqual(parseCoordinates('55.7558, 37.6173'), [37.6173, 55.7558]);
  assert.deepEqual(parseCoordinates('55,7558 37,6173'), [37.6173, 55.7558]);
  assert.deepEqual(parseCoordinates('55,7558; 37,6173'), [37.6173, 55.7558]);
  assert.deepEqual(parseCoordinates('55.7558,37.6173'), [37.6173, 55.7558]);
});

test('degree and hemisphere suffixes set coordinate signs', () => {
  assert.deepEqual(parseCoordinates('33.8688° S 151.2093° E'), [151.2093, -33.8688]);
  assert.deepEqual(parseCoordinates('55,75° С; 37,62° З'), [-37.62, 55.75]);
});

test('out-of-range coordinates are distinguishable from a search by name', () => {
  assert.equal(parseCoordinates('91, 181'), null);
  assert.equal(parseCoordinates('55.75, Infinity'), null);
  assert.equal(looksLikeCoordinates('91, 181'), true);
  assert.equal(looksLikeCoordinates('Нижний Тагил'), false);
});

test('Russian city prefixes match local names and give map coordinates', async () => {
  const [moscow] = await searchCities('  МоСкВ ');
  assert.equal(moscow.name, 'Москва');
  assert.ok(Math.abs(moscow.coordinates[0] - 37.6178) < 0.01);
  assert.ok(Math.abs(moscow.coordinates[1] - 55.7520) < 0.01);
});

test('a Cyrillic alias finds a city with a different Latin name', async () => {
  const [paris] = await searchCities('Париж');
  assert.equal(paris.name, 'Париж');
  assert.ok(Math.abs(paris.coordinates[0] - 2.35) < 0.02);
  assert.ok(Math.abs(paris.coordinates[1] - 48.85) < 0.02);
});

test('search retains the spelling of an exactly matched localized name', async () => {
  const [munich] = await searchCities('MÜNCHEN');
  assert.equal(munich.name, 'München');
});

test('same-name cities are distinct and have disambiguating details', async () => {
  const springfields = (await searchCities('Springfield')).filter(({ name }) => name === 'Springfield');
  assert.ok(springfields.length >= 2);
  assert.notEqual(springfields[0].detail, springfields[1].detail);
  assert.notDeepEqual(springfields[0].coordinates, springfields[1].coordinates);
});
