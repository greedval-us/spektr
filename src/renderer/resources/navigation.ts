import type { TargetsApi } from '../api/types.ts';

type NavigationId<T extends Record<string, { id: string }>> = T[keyof T]['id'];

export const pages = {
  sessions: { id: 'workspace', label: 'Сессии Telegram', returnLabel: 'К сессиям' },
  monitoring: { id: 'monitoring', label: 'Мониторинг', returnLabel: 'К мониторингу' },
  groups: { id: 'groups', label: 'Группы и каналы', returnLabel: 'К группам и каналам' },
  rules: { id: 'rules', label: 'Слова и ID', returnLabel: 'К словам и ID' },
  matches: { id: 'matches', label: 'Совпадения', returnLabel: 'К совпадениям' },
  settings: { id: 'settings', label: 'Настройки' },
} as const;
export type PageId = NavigationId<typeof pages>;

export const settingsTabs = {
  general: { id: 'general', label: 'Общие' },
  server: { id: 'server', label: 'Сервер' },
  startup: { id: 'startup', label: 'Запуск' },
} as const;
export type SettingsTab = NavigationId<typeof settingsTabs>;

export const groupTabs = {
  queue: { id: 'queue', label: 'Очередь' },
  import: { id: 'import', label: 'Добавить списком' },
} as const;
export type GroupTab = NavigationId<typeof groupTabs>;

export const ruleTabs = {
  entries: { id: 'entries', label: 'Записи' },
  collections: { id: 'collections', label: 'Коллекции' },
} as const;
export type RuleTab = NavigationId<typeof ruleTabs>;

export type MembershipTab = Parameters<TargetsApi['listSessionTargets']>[0]['category'];
export const membershipTabs = {
  joined: { id: 'joined', label: 'Вступила' },
  waiting: { id: 'waiting', label: 'Ожидают вступления' },
} as const satisfies { [K in MembershipTab]: { id: K; label: string } };

export const tabId = (prefix: string, id: string) => prefix + '-tab-' + id;
export const panelId = (prefix: string, id: string) => prefix + '-panel-' + id;

export const serverIndicator = {
  online: 'Подключено', offline: 'Нет подключения', failed: 'Ошибка связи',
  approval: 'Ждём подтверждения', connecting: 'Подключение…', settings: 'Настройки сервера',
};
