import { matchSortFields } from '../contracts/matches.js';
import { isRulePriority } from '../contracts/validation.js';

export const VISUAL_STYLES = /** @type {const} */ ([
  { value: 'standard', label: 'Стандартная' },
  { value: 'imperium', label: 'Warhammer 40K' },
  { value: 'witcher', label: 'Ведьмак' },
  { value: 'cyberpunk', label: 'Киберпанк' },
]);

export const THEMES = /** @type {const} */ ([
  { value: 'system', label: 'Системная' },
  { value: 'light', label: 'Светлая' },
  { value: 'dark', label: 'Тёмная' },
]);

export const FONT_FAMILIES = /** @type {const} */ ([
  { value: 'system', label: 'Системный' },
  { value: 'arial', label: 'Arial' },
  { value: 'georgia', label: 'Georgia' },
  { value: 'verdana', label: 'Verdana' },
]);

export const FONT_SIZES = /** @type {const} */ ([
  { value: 'small', label: 'Мелкий' },
  { value: 'standard', label: 'Стандартный' },
  { value: 'large', label: 'Крупный' },
  { value: 'extra-large', label: 'Очень крупный' },
]);

export const PALETTES = /** @type {const} */ ([
  { value: 'blue', label: 'Синяя' },
  { value: 'violet', label: 'Фиолетовая' },
  { value: 'teal', label: 'Бирюзовая' },
  { value: 'amber', label: 'Янтарная' },
]);

export const DEFAULT_SETTINGS = Object.freeze({
  priorityColors: Object.freeze({}), priorityAlerts: Object.freeze({}),
  matchOrder: Object.freeze({ sortBy: '', ascending: false }),
  visualStyle: 'standard', theme: 'system', hidden: false, fontFamily: 'system', fontSize: 'standard', palette: 'blue',
});

export const choices = { visualStyle: VISUAL_STYLES, theme: THEMES, fontFamily: FONT_FAMILIES, fontSize: FONT_SIZES, palette: PALETTES };

/** @param {unknown} key @param {unknown} value */
export function isValidSetting(key, value) {
  if (key === 'matchOrder') {
    return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
      Object.keys(value).length === 2 && 'sortBy' in value && 'ascending' in value &&
      matchSortFields.some(field => field === value.sortBy) && typeof value.ascending === 'boolean';
  }
  if (key === 'priorityColors' || key === 'priorityAlerts') {
    return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
      Object.entries(value).every(([id, option]) => String(Number(id)) === id && isRulePriority(Number(id)) &&
        typeof option === 'string' && (key === 'priorityColors'
          ? /^#[0-9a-f]{6}$/i.test(option) : ['sound', 'system', 'both'].includes(option)));
  }
  if (key === 'hidden') return typeof value === 'boolean';
  return typeof key === 'string' && Object.hasOwn(choices, key)
    && choices[/** @type {keyof typeof choices} */ (key)].some(option => option.value === value);
}
