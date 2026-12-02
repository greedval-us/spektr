export const THEMES = [
  { value: 'system', label: 'Системная' },
  { value: 'light', label: 'Светлая' },
  { value: 'dark', label: 'Тёмная' },
];

export const FONT_FAMILIES = [
  { value: 'system', label: 'Системный' },
  { value: 'arial', label: 'Arial' },
  { value: 'georgia', label: 'Georgia' },
  { value: 'verdana', label: 'Verdana' },
];

export const FONT_SIZES = [
  { value: 'small', label: 'Мелкий' },
  { value: 'standard', label: 'Стандартный' },
  { value: 'large', label: 'Крупный' },
  { value: 'extra-large', label: 'Очень крупный' },
];

export const PALETTES = [
  { value: 'blue', label: 'Синяя' },
  { value: 'violet', label: 'Фиолетовая' },
  { value: 'teal', label: 'Бирюзовая' },
  { value: 'amber', label: 'Янтарная' },
];

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'system', hidden: false, fontFamily: 'system', fontSize: 'standard', palette: 'blue',
});

const choices = { theme: THEMES, fontFamily: FONT_FAMILIES, fontSize: FONT_SIZES, palette: PALETTES };

export function isValidSetting(key, value) {
  if (key === 'hidden') return typeof value === 'boolean';
  return typeof key === 'string' && Object.hasOwn(choices, key)
    && choices[key].some(option => option.value === value);
}
