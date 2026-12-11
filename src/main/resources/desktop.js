import { DESKTOP_APP } from '../config/desktop.js';

export const desktopMessages = Object.freeze({
  invalidSetting: 'Недопустимая настройка или значение.',
  startupFailed: `Ошибка запуска ${DESKTOP_APP.name}`,
  windowFailed: 'Не удалось открыть главное окно. Проверьте сборку и повторите запуск.',
  themeReadFailed: `Не удалось прочитать тему ${DESKTOP_APP.name}`,
});
