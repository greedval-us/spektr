import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { RulesApi } from '../../shared/desktop.ts';
import { maxForms, wordPattern } from '../../shared/contracts/vocabulary.ts';
import type { UnaryTransport } from './wire.ts';
import { TelegramError } from './errors.js';

const digest = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
type Actions = Pick<RulesApi, 'getDictionary' | 'saveDictionaryEntry' | 'dictionarySnapshot'>;

// Only public, content-addressed assets are cached. User entries always come
// from the authenticated channel and must not cross a connection change.
class ArchiveReader {
  readonly #bundled: URL;
  #cache: { hash: string; data: Buffer } | undefined;

  constructor(file: string) {
    this.#bundled = new URL('../../shared/contracts/' + file, import.meta.url);
  }

  async local() {
    const data = await readFile(this.#bundled);
    return { data, hash: digest(data) };
  }

  async read(transport: UnaryTransport, channel: object, hash: string) {
    this.#cache ??= await this.local();
    if (this.#cache.hash === hash) return this.#cache.data;
    if (!/^[a-f0-9]{64}$/.test(hash)) throw TelegramError.invalidResponse();
    let offset = 0;
    const chunks = [];
    for (;;) {
      const part = await transport.unary('readDictionaryPart', { hash, offset }, channel);
      if (!part.data.length || (offset += part.data.length) > 16 * 1024 * 1024) throw TelegramError.invalidResponse();
      chunks.push(part.data);
      if (!part.more) break;
    }
    const data = Buffer.concat(chunks);
    if (digest(data) !== hash) throw TelegramError.invalidResponse();
    this.#cache = { hash, data };
    return data;
  }
}

export function dictionaryActions(transport: UnaryTransport): Actions {
  const primary = new ArchiveReader('russian.zip');
  const wiki = new ArchiveReader('wiktionary.gz');
  return {
    getDictionary: () => transport.unary('getDictionary', {}),
    saveDictionaryEntry(input) {
      if (!input || !/^[1-9]\d{0,18}$/.test(input.revision) || !wordPattern.test(input.lemma) ||
          typeof input.remove !== 'boolean' || !Array.isArray(input.forms) || input.forms.length > maxForms ||
          !input.forms.every(word => typeof word === 'string' && wordPattern.test(word))) throw TelegramError.invalidInput();
      return transport.unary('saveDictionaryEntry', input);
    },
    async dictionarySnapshot(known) {
      try {
        const channel = transport.activeChannel();
        const state = await transport.unary('getDictionary', {}, channel);
        const archives = digest(state.primaryHash + state.wikiHash) + '.';
        const stamp = archives + digest(JSON.stringify(state));
        if (stamp === known || !transport.isCurrent(channel)) return null;
        if (known.startsWith(archives)) return { entries: state.entries, stamp };
        const base = await primary.read(transport, channel, state.primaryHash);
        const extra = await wiki.read(transport, channel, state.wikiHash);
        if (!transport.isCurrent(channel)) return null;
        return { primary: base, wiki: extra, entries: state.entries, stamp };
      } catch {
        if (known) return null;
        return { primary: (await primary.local()).data, wiki: (await wiki.local()).data, entries: [], stamp: 'bundled' };
      }
    },
  };
}
