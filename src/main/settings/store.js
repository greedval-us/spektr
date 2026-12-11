import { DEFAULT_SETTINGS, isValidSetting } from '../../shared/config/preferences.js';
import { desktopMessages } from '../resources/desktop.js';
import { createProfileDocument } from './profileDocument.js';
import { createServerProfile } from './serverProfile.js';

function publicSettings(data) {
  const settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(settings)) {
    if (isValidSetting(key, data[key])) settings[key] = data[key];
  }
  return settings;
}

export function createSettingsStore(directory, safeStorage) {
  const profile = createProfileDocument(directory);
  return {
    ...createServerProfile(profile, safeStorage),
    read: () => publicSettings(profile.read()),
    set(key, value) {
      if (!isValidSetting(key, value)) throw new TypeError(desktopMessages.invalidSetting);
      const data = { ...profile.read(), [key]: value };
      profile.write(data);
      return publicSettings(data);
    },
  };
}
