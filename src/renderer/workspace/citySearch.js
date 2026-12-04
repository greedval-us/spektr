const NUMBER_WITH_DOT = String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)`;
const NUMBER_WITH_COMMA = NUMBER_WITH_DOT.replaceAll('\\.', '[.,]');
const coordinatePattern = (number, separator) => new RegExp(
  `^(${number})\\s*°?\\s*([NSСЮ]?)${separator}(${number})\\s*°?\\s*([EWВЗ]?)$`, 'iu',
);
const coordinatePairs = [
  coordinatePattern(NUMBER_WITH_DOT, String.raw`\s*,\s*`),
  coordinatePattern(NUMBER_WITH_COMMA, String.raw`(?:\s*;\s*|\s*,\s+|\s+)`),
];
const negativeHemispheres = /^[SWЮЗ]$/iu;
const countries = new Intl.DisplayNames('ru', { type: 'region' });
const cityResultLimit = 8;
let cityIndex;

function normalizeSpelling(name) {
  return name.trim().toLowerCase().normalize('NFC')
    .replace(/[‐‑‒–—−]/gu, '-').replace(/\s+/gu, ' ');
}

function foldName(spelling) {
  return spelling.replaceAll('ё', 'е').normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC');
}

function coordinatesText(query) {
  return query.trim().replaceAll('−', '-');
}

export function looksLikeCoordinates(query) {
  const text = coordinatesText(query);
  return /^[+-]?[.,]?\d[\d\s.,;°+\-NSСЮEWВЗ]*$/iu.test(text) && /[\s,;]/u.test(text);
}

function signedCoordinate(text, hemisphere) {
  const value = Number(text.replace(',', '.'));
  if (!hemisphere) return value;
  if (negativeHemispheres.test(hemisphere)) return -Math.abs(value);
  return value < 0 ? NaN : value;
}

// Coordinates are entered latitude first and returned in the map's [longitude, latitude] order.
export function parseCoordinates(query) {
  const text = coordinatesText(query);
  for (const pattern of coordinatePairs) {
    const match = pattern.exec(text);
    if (!match) continue;
    const [, latitudeText, northSouth, longitudeText, eastWest] = match;
    const latitude = signedCoordinate(latitudeText, northSouth);
    const longitude = signedCoordinate(longitudeText, eastWest);
    if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return [longitude, latitude];
  }
  return null;
}

function loadCityIndex() {
  cityIndex ??= import('./mapCities.json', { with: { type: 'json' } }).then(({ default: data }) => (
    data.cities.map(([name, coordinates, area, aliases = []]) => ({
      name,
      area: data.areas[area],
      coordinates,
      names: [name, ...aliases].map(label => {
        const spelling = normalizeSpelling(label);
        return { label, spelling, key: foldName(spelling) };
      }),
    }))
  ));
  return cityIndex;
}

function matchName(names, query, search) {
  let best;
  for (const { label, spelling, key } of names) {
    if (spelling === query) return { label, rank: 0 };
    let rank;
    if (key === search) rank = 1;
    else if (key.startsWith(search)) rank = 2;
    else if (key.includes(search)) rank = 3;
    else continue;
    if (!best || rank < best.rank) best = { label, rank };
  }
  return best;
}

function cityDetail(city) {
  const [country, region] = city.area;
  const countryName = countries.of(country);
  return region && region !== city.name && region !== countryName
    ? `${region}, ${countryName}`
    : countryName;
}

export async function searchCities(query) {
  const spelling = normalizeSpelling(query);
  const search = foldName(spelling);
  if (search.length < 2) return [];

  const matches = [[], [], [], []];
  const cities = await loadCityIndex();
  // The snapshot is sorted by population. Each group keeps that order.
  for (const city of cities) {
    const match = matchName(city.names, spelling, search);
    if (!match) continue;
    const group = matches[match.rank];
    if (group.length < cityResultLimit) group.push({ city, name: match.label });
    if (matches[0].length >= cityResultLimit) break;
  }

  return matches.flat().slice(0, cityResultLimit).map(({ city, name }) => ({
    name, detail: cityDetail(city), coordinates: city.coordinates,
  }));
}
