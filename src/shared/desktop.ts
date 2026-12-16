import type { Access, Endpoint } from './connection.ts';
import type { matchSortFields } from './contracts/matches.js';
import type { choices } from './config/preferences.js';
import type { SessionsApi, LoginApi } from './api/sessions.ts';
import type { TargetsApi } from './api/targets.ts';
import type { RulesApi } from './api/rules.ts';
import type { MatchesApi } from './api/matches.ts';
import type { CaptureApi } from './api/capture.ts';

export type { Access, Endpoint };
export type * from './api/common.ts';
export type * from './api/sessions.ts';
export type * from './api/targets.ts';
export type * from './api/rules.ts';
export type * from './api/matches.ts';
export type * from './api/capture.ts';

export interface ConnectionApi {
  state(): Promise<Access>;
  restore(): Promise<Access>;
  onAccessChanged(listener: (state: Access) => void): () => void;
}

export type Settings = {
  [Key in keyof typeof choices]: (typeof choices)[Key][number]['value'];
} & {
  hidden: boolean;
  priorityColors: Record<string, string>;
  priorityAlerts: Record<string, 'sound' | 'system' | 'both'>;
  matchOrder: { sortBy: typeof matchSortFields[number]; ascending: boolean };
};
export interface SettingsApi {
  checkUpdate(): Promise<{ message: string }>;
  startup(enabled?: boolean): Promise<{ supported: boolean; enabled: boolean }>;
  read(): Promise<Settings>;
  set<Key extends keyof Settings>(key: Key, value: Settings[Key]): Promise<Settings>;
}

export type Disconnected = { endpoint: null; status: 'disconnected' };
export type Health = { endpoint: Endpoint; status: 'connected' | 'database_unavailable' | 'invalid_response' | 'unreachable' };
export interface ServerApi {
  read(): Promise<Health | Disconnected>;
  connect(input: Endpoint & ({ grpcPort: number; tls: boolean } | { grpcPort?: never; tls?: never })): Promise<Health>;
  disconnect(): Promise<Disconnected>;
}

export type TelegramApi = SessionsApi & RulesApi & TargetsApi & MatchesApi & ConnectionApi & CaptureApi & LoginApi;
export type TelegramCalls = Omit<TelegramApi, 'onAccessChanged'>;
export type TelegramHandlers = {
  [K in keyof TelegramCalls]: (...args: Parameters<TelegramCalls[K]>) =>
    ReturnType<TelegramCalls[K]> | Awaited<ReturnType<TelegramCalls[K]>>;
};
export type TelegramChannels = {
  [K in keyof TelegramCalls]: Parameters<TelegramCalls[K]> extends [] ? 'none' : 'input';
};
