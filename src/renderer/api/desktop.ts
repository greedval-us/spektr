import { telegramApi, type ResultCalls } from './telegram.ts';
import { hasInjectionContext, inject, type InjectionKey } from 'vue';
import type {
  CaptureApi, ConnectionApi, LoginApi, MatchesApi, RulesApi, ServerApi, SessionsApi, SettingsApi, TargetsApi,
  TelegramApi,
} from './types.ts';

export { DesktopError, type ResultCalls } from './telegram.ts';

interface Bridge {
  spektrTelegram: TelegramApi & { results?: ResultCalls };
  spektrServer: ServerApi;
  spektrSettings: SettingsApi;
}

declare global {
  interface Window extends Bridge {}
}

export interface DesktopApi {
  sessions: SessionsApi;
  rules: RulesApi;
  targets: TargetsApi;
  matches: MatchesApi;
  capture: CaptureApi;
  login: LoginApi;
  connection: ConnectionApi;
  settings: SettingsApi;
  server: ServerApi;
}

// Each consumer sees only its own operations. The preload allowlist remains the IPC boundary.
export function createDesktopApi(bridge: Bridge): DesktopApi {
  const telegram = telegramApi(bridge.spektrTelegram);
  return {
    sessions: telegram,
    rules: telegram,
    targets: telegram,
    matches: telegram,
    capture: telegram,
    login: telegram,
    connection: telegram,
    settings: bridge.spektrSettings,
    server: bridge.spektrServer,
  };
}

export const desktopKey: InjectionKey<DesktopApi> = Symbol('desktop');

function useDesktop(): DesktopApi {
  // Stores may also run without a Vue app (for example in a standalone Pinia instance).
  if (!hasInjectionContext()) return createDesktopApi(globalThis.window);
  const api = inject(desktopKey);
  if (!api) throw new Error('Desktop API provider missing');
  return api;
}

export const useSessionsApi = () => useDesktop().sessions;
export const useTargetsApi = () => useDesktop().targets;
export const useMatchesApi = () => useDesktop().matches;
export const useRulesApi = () => useDesktop().rules;
export const useConnectionApi = () => useDesktop().connection;
export const useCaptureApi = () => useDesktop().capture;
export const useLoginApi = () => useDesktop().login;
export const useSettingsApi = () => useDesktop().settings;
export const useServerApi = () => useDesktop().server;
