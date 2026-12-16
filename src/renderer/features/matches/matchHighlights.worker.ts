import { RussianLemmatizer } from '../../../shared/contracts/russian-lemmatizer.ts';
import { Vocabulary, PersonalDictionary, Wiktionary, type DictionarySnapshot } from '../../../shared/contracts/vocabulary.ts';
import { highlight, needsDictionary } from './matchHighlights.ts';
import type { HighlightRequest } from './matchHighlights.ts';

const ready = Promise.withResolvers<void>();
let dictionary: Vocabulary | undefined;

type Message = HighlightRequest | { snapshot: DictionarySnapshot | undefined };
globalThis.onmessage = async ({ data }: MessageEvent<Message>) => {
  if ('snapshot' in data) {
    if (data.snapshot) {
      const { primary, wiki, entries } = data.snapshot;
      const personal = new PersonalDictionary(entries);
      dictionary = primary
        ? new Vocabulary(new RussianLemmatizer(primary), new Wiktionary(wiki), personal)
        : dictionary?.withPersonal(personal);
    }
    ready.resolve();
    return;
  }
  if (needsDictionary(data.reasons)) await ready.promise;
  globalThis.postMessage(highlight(data, dictionary));
};
