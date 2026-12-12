import { DEFAULT_SETTINGS, isValidSetting } from '../../shared/config/preferences.js';
import { desktopMessages } from '../resources/desktop.js';
import { createProfileDocument } from './profileDocument.js';
import { createServerProfile } from './serverProfile.js';

/** @param {Record<string, unknown>} data @returns {import('../../shared/desktop.ts').Settings} */
function publicSettings(data) {
  const settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(settings)) {
    if (isValidSetting(key, data[key])) Object.assign(settings, { [key]: data[key] });
  }
  return settings;
}

/** @param {string} directory @param {Electron.SafeStorage} [safeStorage] */
export function createSettingsStore(directory, safeStorage) {
  const profile = createProfileDocument(directory);
  return {
    ...createServerProfile(profile, safeStorage),
    read: () => publicSettings(profile.read()),
    /** @param {string} key @param {unknown} value */
    set(key, value) {
      if (!isValidSetting(key, value)) throw new TypeError(desktopMessages.invalidSetting);
      const data = { ...profile.read(), [key]: value };
      profile.write(data);
      return publicSettings(data);
    },
  };
}
