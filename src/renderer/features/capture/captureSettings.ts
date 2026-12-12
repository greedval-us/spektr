import type { CaptureChange, Membership, Selection } from '../../api/types.ts';
import { captureModes } from '../../../shared/config/capture.js';

export type CaptureDraft = { paused?: boolean; scenarioId?: string };

function common(chats: Membership[], read: (chat: Membership) => string) {
  if (!chats[0]) return captureModes.keep;
  const value = read(chats[0]);
  return chats.every(chat => read(chat) === value) ? value : captureModes.keep;
}

export function captureDefaults(chats: Membership[]) {
  return {
    mode: common(chats, chat => chat.paused ? captureModes.paused : captureModes.active),
    scenarioId: common(chats, chat => chat.scenarioId || ''),
  };
}

export function captureChanges(initial: ReturnType<typeof captureDefaults>, mode: string, scenarioId: string): CaptureDraft {
  return {
    ...(mode !== captureModes.keep && mode !== initial.mode && { paused: mode === captureModes.paused }),
    ...(scenarioId !== captureModes.keep && scenarioId !== initial.scenarioId && { scenarioId }),
  };
}

export function captureRequest(selection: Selection, chats: Membership[], changes: CaptureDraft, expectedScenarioVersion?: string): CaptureChange {
  const expected = chats.map(chat => ({
    chatId: chat.chatId,
    paused: Boolean(chat.paused),
    scenarioId: chat.scenarioId || '',
  }));
  const request = { ...selection, expected };
  if (changes.scenarioId === '') return { ...request, ...changes, scenarioId: '' };
  if (changes.scenarioId && expectedScenarioVersion) {
    return { ...request, ...changes, scenarioId: changes.scenarioId, expectedScenarioVersion };
  }
  if (changes.scenarioId === undefined && changes.paused !== undefined) return { ...request, paused: changes.paused };
  throw new TypeError('Missing capture change or scenario version');
}

// The server can return the requested chats in any order and omits departed chats.
export function captureSnapshot(chatIds: string[], memberships: Membership[], previous: Membership[] | null) {
  const byId = new Map(memberships.map(chat => [chat.chatId, chat]));
  const chats = chatIds.map(id => byId.get(id)).filter(chat => chat !== undefined);
  const removed = chatIds.length - chats.length;
  const changed = previous?.some(chat => {
    const current = byId.get(chat.chatId);
    return current && (Boolean(current.paused) !== Boolean(chat.paused) ||
      (current.scenarioId || '') !== (chat.scenarioId || ''));
  });
  return { chats, removed, changed };
}
