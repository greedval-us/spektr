import { nextTick, ref, shallowRef, type Ref } from 'vue';
import type { ConversationMessage, MatchesApi } from '../../api/types.ts';

type Direction = 'initial' | 'older' | 'newer';

export function useConversation(api: Pick<MatchesApi, 'readConversation'>, id: string, feed: Ref<HTMLElement | null>) {
  const items = shallowRef<ConversationMessage[]>([]);
  const post = shallowRef<ConversationMessage | null>(null);
  const anchor = ref(0);
  const discussion = ref(false);
  const wholeChat = ref(false);
  const busy = ref(false);
  const failed = ref<Direction>();
  const older = ref(0);
  const newer = ref(0);

  async function load(direction: Direction = 'initial') {
    const initial = direction === 'initial';
    const before = direction === 'older';
    const edge = before ? older : newer;
    if (busy.value || (!initial && !edge.value)) return;
    busy.value = true;
    failed.value = undefined;
    try {
      const page = await api.readConversation({
        id, cursor: initial ? 0 : edge.value, newer: direction === 'newer', wholeChat: wholeChat.value,
      });
      const element = feed.value;
      const height = element?.scrollHeight ?? 0;
      if (initial) {
        anchor.value = page.anchor;
        discussion.value = page.discussion;
        post.value = page.post;
        older.value = page.oldest;
        newer.value = page.newest;
        items.value = page.items;
      } else {
        const next = before ? page.oldest : page.newest;
        edge.value = (before ? next < edge.value : next > edge.value) ? next : 0;
        const boundary = before ? items.value.at(0) : items.value.at(-1);
        const rows = page.items.filter(m => !boundary || (before ? m.id < boundary.id : m.id > boundary.id));
        items.value = before ? [...rows, ...items.value] : [...items.value, ...rows];
      }
      await nextTick();
      if (!element) return;
      if (initial) {
        const target = element.querySelector<HTMLElement>('[aria-current]');
        if (target) target.scrollIntoView({ block: 'center' });
      } else if (before) element.scrollTop += element.scrollHeight - height;
    } catch {
      failed.value = direction;
    } finally {
      busy.value = false;
    }
  }

  function scroll() {
    const el = feed.value;
    if (!el || failed.value) return;
    if (el.scrollTop < 100 && older.value) void load('older');
    else if (el.scrollHeight - el.clientHeight - el.scrollTop < 100 && newer.value) void load('newer');
  }

  function toggle() {
    if (busy.value) return;
    wholeChat.value = !wholeChat.value;
    items.value = [];
    post.value = null;
    anchor.value = older.value = newer.value = 0;
    void load();
  }

  return { items, post, anchor, discussion, wholeChat, busy, failed, older, newer, load, scroll, toggle };
}
