import type { RpcErrorCode, RpcReply } from '../../shared/rpc.ts';
import type { TelegramApi, TelegramCalls } from './types.ts';

export type ResultCalls = {
  [K in keyof TelegramCalls]: (...args: Parameters<TelegramCalls[K]>) => Promise<RpcReply<Awaited<ReturnType<TelegramCalls[K]>>>>;
};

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

export function telegramApi(bridge: TelegramApi & { results?: ResultCalls }): TelegramApi {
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
    getFilteredMatchUnreadCount: unwrap(results.getFilteredMatchUnreadCount),
    markFilteredMatchesViewed: unwrap(results.markFilteredMatchesViewed),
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
    listMonitoring: unwrap(results.listMonitoring),
    listDeferredReplies: unwrap(results.listDeferredReplies),
    controlSource: unwrap(results.controlSource),
    getChatCapture: unwrap(results.getChatCapture),
    setChatCapture: unwrap(results.setChatCapture),
    listPriorities: unwrap(results.listPriorities),
    getDictionary: unwrap(results.getDictionary),
    saveDictionaryEntry: unwrap(results.saveDictionaryEntry),
    dictionarySnapshot: unwrap(results.dictionarySnapshot),
    listRules: unwrap(results.listRules),
    saveRule: unwrap(results.saveRule),
    importRules: unwrap(results.importRules),
    deleteRule: unwrap(results.deleteRule),
    saveCollection: unwrap(results.saveCollection),
    deleteCollection: unwrap(results.deleteCollection),
    saveReview: unwrap(results.saveReview),
    previewRules: unwrap(results.previewRules),
    getActivity: unwrap(results.getActivity),
    setPreferences: unwrap(results.setPreferences),
    requestBackup: unwrap(results.requestBackup),
    readConversation: unwrap(results.readConversation),
    resolveMatchLink: unwrap(results.resolveMatchLink),
    readAvatar: unwrap(results.readAvatar),
    readAttachment: unwrap(results.readAttachment),
    listMatches: unwrap(results.listMatches),
    openTelegramLink: unwrap(results.openTelegramLink),
    markMatchesViewed: unwrap(results.markMatchesViewed),
    markMatchesUnread: unwrap(results.markMatchesUnread),
    previewSessionCleanup: unwrap(results.previewSessionCleanup),
    cleanSession: unwrap(results.cleanSession),
    getSessionCleanup: unwrap(results.getSessionCleanup),
    onAccessChanged: bridge.onAccessChanged,
  };
}
