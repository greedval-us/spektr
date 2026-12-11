import { captureModes } from '../../shared/config/capture.js';

function common(chats, read) {
  const value = read(chats[0]);
  return chats.every(chat => read(chat) === value) ? value : captureModes.keep;
}

export function captureDefaults(chats) {
  return {
    mode: common(chats, chat => chat.paused ? captureModes.paused : captureModes.active),
    scenarioId: common(chats, chat => chat.scenarioId || ''),
  };
}

export function captureChanges(initial, mode, scenarioId) {
  return {
    ...(mode !== captureModes.keep && mode !== initial.mode && { paused: mode === captureModes.paused }),
    ...(scenarioId !== captureModes.keep && scenarioId !== initial.scenarioId && { scenarioId }),
  };
}

export function captureRequest(selection, chats, changes, expectedScenarioVersion) {
  const expected = chats.map(chat => ({
    chatId: chat.chatId,
    paused: Boolean(chat.paused),
    scenarioId: chat.scenarioId || '',
  }));
  return { ...selection, ...changes, expected, ...(changes.scenarioId && { expectedScenarioVersion }) };
}

// The server can return the requested chats in any order and omits departed chats.
export function captureSnapshot(chatIds, memberships, previous) {
  const byId = new Map(memberships.map(chat => [chat.chatId, chat]));
  const chats = chatIds.map(id => byId.get(id)).filter(Boolean);
  const removed = chatIds.length - chats.length;
  const changed = previous?.some(chat => {
    const current = byId.get(chat.chatId);
    return current && (Boolean(current.paused) !== Boolean(chat.paused) ||
      (current.scenarioId || '') !== (chat.scenarioId || ''));
  });
  return { chats, removed, changed };
}
