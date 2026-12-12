import type { RpcErrorCode, RpcReply } from '../../shared/rpc.ts';
import { hasInjectionContext, inject, type InjectionKey } from 'vue';
import type {
  CaptureApi, ConnectionApi, LoginApi, MatchesApi, RulesApi, ServerApi, SessionsApi, SettingsApi, TargetsApi,
} from './types.ts';

type TelegramApi = SessionsApi & RulesApi & TargetsApi & MatchesApi & ConnectionApi & CaptureApi & LoginApi;
type TelegramCalls = Omit<TelegramApi, 'onAccessChanged'>;
export type ResultCalls = {
  [K in keyof TelegramCalls]: (...args: Parameters<TelegramCalls[K]>) => Promise<RpcReply<Awaited<ReturnType<TelegramCalls[K]>>>>;
};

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
  readonly code: RpcErrorCode;

  constructor(message: string, code: RpcErrorCode) {
    super(message);
    this.name = 'DesktopError';
    this.code = code;
  }

  // A conflict or missing record still needs a fresh snapshot, as does an uncertain outcome.
  get needsWriteCheck(): boolean {
    return !DesktopError.#rejections.has(this.code);
  }
}

function unwrap<Args extends unknown[], Result>(send: (...args: Args) => Promise<RpcReply<Result>>) {
  return async (...args: Args): Promise<Result> => {
    const reply = await send(...args);
    if ('error' in reply) throw new DesktopError(reply.error, reply.code);
    return reply.state;
  };
}

function telegramApi(bridge: Bridge['spektrTelegram']): TelegramApi {
  if (!bridge?.results) return bridge;
  const { results } = bridge;
  // Keep the mapping exhaustive. Changing a parameter or reply must fail type checking here.
  return {
    state: unwrap(results.state),
    restore: unwrap(results.restore),
    listSessions: unwrap(results.listSessions),
    cancelLogin: unwrap(results.cancelLogin),
    listCaptureScenarios: unwrap(results.listCaptureScenarios),
    getMatchUnreadCount: unwrap(results.getMatchUnreadCount),
    listSessionErrors: unwrap(results.listSessionErrors),
    connectSession: unwrap(results.connectSession),
    deleteSession: unwrap(results.deleteSession),
    startLogin: unwrap(results.startLogin),
    answerLogin: unwrap(results.answerLogin),
    setParticipation: unwrap(results.setParticipation),
    listTargets: unwrap(results.listTargets),
    listSessionTargets: unwrap(results.listSessionTargets),
    listSessionMemberships: unwrap(results.listSessionMemberships),
    getSessionMembership: unwrap(results.getSessionMembership),
    addTarget: unwrap(results.addTarget),
    addTargets: unwrap(results.addTargets),
    deleteTarget: unwrap(results.deleteTarget),
    retryTarget: unwrap(results.retryTarget),
    saveCaptureScenario: unwrap(results.saveCaptureScenario),
    deleteCaptureScenario: unwrap(results.deleteCaptureScenario),
    getChatCapture: unwrap(results.getChatCapture),
    setChatCapture: unwrap(results.setChatCapture),
    listRules: unwrap(results.listRules),
    saveRule: unwrap(results.saveRule),
    importRules: unwrap(results.importRules),
    deleteRule: unwrap(results.deleteRule),
    saveCollection: unwrap(results.saveCollection),
    deleteCollection: unwrap(results.deleteCollection),
    listMatches: unwrap(results.listMatches),
    openTelegramLink: unwrap(results.openTelegramLink),
    markMatchesViewed: unwrap(results.markMatchesViewed),
    previewSessionCleanup: unwrap(results.previewSessionCleanup),
    cleanSession: unwrap(results.cleanSession),
    getSessionCleanup: unwrap(results.getSessionCleanup),
    onAccessChanged: bridge.onAccessChanged,
  };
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
