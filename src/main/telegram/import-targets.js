import { setImmediate as yieldToMain } from 'node:timers/promises';
import grpc from '@grpc/grpc-js';
import { fitsTargetImport } from '../../shared/config/targetImport.js';
import { telegramMessages } from '../resources/telegram.js';
import { rpcError, TelegramError } from './errors.js';
import { createTargetSender, validReference } from './target-requests.js';

const linesPerTurn = 4096;

// Scan in place instead of retaining a split array alongside the deduplication map.
function* scanTargetLines(text, chunkSize) {
  if (typeof text !== 'string') throw TelegramError.invalidInput(telegramMessages.missingTargets);
  if (!fitsTargetImport(text)) throw TelegramError.invalidInput(telegramMessages.targetImportTooLarge);
  let duplicates = 0;
  const lines = new Map();
  const separator = /\r\n|[\r\n]/g;
  let start = 0;
  for (let line = 1; start < text.length; line++) {
    const end = separator.exec(text);
    const reference = text.slice(start, end?.index ?? text.length).trim();
    if (reference) {
      if (lines.has(reference)) duplicates++;
      else lines.set(reference, line);
    }
    if (!end) break;
    start = separator.lastIndex;
    if (line % chunkSize === 0 && start < text.length) yield;
  }
  return { lines, duplicates };
}

export function parseTargetLines(text) {
  return scanTargetLines(text, Infinity).next().value;
}

export async function importTargets(text, { unary, activeChannel, isCurrent }) {
  const reader = scanTargetLines(text, linesPerTurn);
  let step = reader.next();
  // Pin the destination before yielding. Changing servers must never redirect a paste.
  let current, connectionError;
  try { current = activeChannel(); }
  catch (error) { connectionError = error; }
  while (!step.done) {
    await yieldToMain();
    step = reader.next();
  }
  const { lines, duplicates } = step.value;
  const result = { accepted: 0, duplicates, failures: [], remaining: [], interrupted: '' };
  const entries = [...lines.keys()];
  const acceptedIds = new Set();
  let start = 0;

  function record(id) {
    const reference = entries[start++];
    if (!id) {
      result.failures.push({ line: lines.get(reference), reference, message: telegramMessages.invalidReference });
      result.remaining.push(reference);
    } else if (acceptedIds.has(id)) result.duplicates++;
    else acceptedIds.add(id);
  }

  const send = createTargetSender((method, payload) => unary(method, payload, current));
  while (start < entries.length && !result.interrupted) {
    if (!validReference(entries[start])) {
      record('');
      continue;
    }
    try {
      if (connectionError) throw connectionError;
      if (!isCurrent(current)) throw rpcError(grpc.status.CANCELLED);
      const reply = await send(entries, start, !acceptedIds.size);
      for (const id of reply.targetIds) record(id);
      if (reply.errorCode) result.interrupted = rpcError(grpc.status[reply.errorCode]).message;
    } catch (error) {
      if (current && !isCurrent(current)) result.interrupted = rpcError(grpc.status.CANCELLED).message;
      else result.interrupted = error instanceof TelegramError ? error.message : telegramMessages.importFailed;
    }
  }
  result.remaining = result.remaining.concat(entries.slice(start));
  result.accepted = acceptedIds.size;
  return result;
}
