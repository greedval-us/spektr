import { fitsTargetImport } from '../../../shared/config/targetImport.js';

// Only collapse identical lines here. Telegram invite hashes are case-sensitive.
export function inspectDraft(text: string) {
  if (!fitsTargetImport(text)) return null;
  const references = new Set<string>();
  let duplicates = 0;
  for (const match of text.matchAll(/[^\r\n]+/g)) {
    const reference = match[0].trim();
    if (!reference) continue;
    if (references.has(reference)) duplicates++;
    else references.add(reference);
  }
  return { references, duplicates };
}
