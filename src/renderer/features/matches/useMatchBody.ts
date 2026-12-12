import { inject, onScopeDispose, provide, shallowRef, watch } from 'vue';
import type { InjectionKey, Ref } from 'vue';
import type { Observation } from '../../api/types.ts';
import { matchPreview } from '../../config/workspace.js';
import { MatchHighlighter } from './matchHighlighter.ts';
import { matchBody } from './matchHighlights.ts';
import type { MatchPreview } from './matchHighlights.ts';

const highlighterKey: InjectionKey<MatchHighlighter> = Symbol('matchHighlighter');

export function provideMatchHighlighter() {
  const service = new MatchHighlighter();
  provide(highlighterKey, service);
  onScopeDispose(() => service.dispose());
}

export function useMatchBody(item: () => Observation, expanded: Ref<boolean>) {
  const service = inject(highlighterKey, null);
  const result = shallowRef<MatchPreview>({ parts: [], truncated: false });
  watch([() => item().text || '', () => item().reasons, expanded], ([text, reasons, full], _, cleanup) => {
    const background = service && text.length * reasons.length > matchPreview.maxSyncHighlightWork;
    const body = matchBody(text, background ? [] : reasons);
    result.value = { parts: full ? body.full : body.preview, truncated: body.truncated };
    if (background) cleanup(service.render(text, reasons, full, value => { result.value = value; }));
  }, { immediate: true });
  return result;
}
