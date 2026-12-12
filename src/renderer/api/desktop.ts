import { hasInjectionContext, inject, type InjectionKey } from 'vue';
import type {
  CaptureApi, ConnectionApi, LoginApi, MatchesApi, RulesApi, ServerApi, SessionsApi, SettingsApi, TargetsApi,
} from './types.ts';

type TelegramApi = SessionsApi & RulesApi & TargetsApi & MatchesApi & ConnectionApi & CaptureApi & LoginApi;
type TelegramCalls = Omit<TelegramApi, 'onAccessChanged'>;
type Reply = { state: unknown } | { error: string; code: string };
type ResultCalls = Record<keyof TelegramCalls, (input?: unknown) => Promise<Reply>>;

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

export class DesktopError extends Error {
  static #rejections = new Set([
    'INVALID_ARGUMENT', 'UNAUTHENTICATED', 'PERMISSION_DENIED', 'UNIMPLEMENTED', 'FAILED_PRECONDITION',
  ]);
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'DesktopError';
    this.code = code;
  }

  // A conflict or missing record still needs a fresh snapshot, as does an uncertain outcome.
  get needsWriteCheck(): boolean {
    return !DesktopError.#rejections.has(this.code);
  }
}

function telegramApi(bridge: Bridge['spektrTelegram']): TelegramApi {
  if (!bridge?.results) return bridge;
  const calls = Object.entries(bridge.results).map(([action, send]) => [action, async (input?: unknown) => {
    const reply = await send(input);
    if ('error' in reply) throw new DesktopError(reply.error, reply.code);
    return reply.state;
  }] as const);
  const operations = Object.fromEntries(calls) as TelegramCalls;
  return { ...operations, onAccessChanged: bridge.onAccessChanged };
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
