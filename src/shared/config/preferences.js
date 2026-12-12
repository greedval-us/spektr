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
  theme: 'system', hidden: false, fontFamily: 'system', fontSize: 'standard', palette: 'blue',
});

export const choices = { theme: THEMES, fontFamily: FONT_FAMILIES, fontSize: FONT_SIZES, palette: PALETTES };

/** @param {unknown} key @param {unknown} value */
export function isValidSetting(key, value) {
  if (key === 'hidden') return typeof value === 'boolean';
  return typeof key === 'string' && Object.hasOwn(choices, key)
    && choices[/** @type {keyof typeof choices} */ (key)].some(option => option.value === value);
}
