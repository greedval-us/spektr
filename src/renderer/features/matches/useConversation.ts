import { nextTick, ref, shallowRef, type Ref } from 'vue';
import { DesktopError } from '../../api/telegram.ts';
import type { ConversationMessage, MatchesApi } from '../../api/types.ts';
import { conversationNotice } from './conversationNotice.ts';

type Direction = 'initial' | 'switch' | 'older' | 'newer';

export function useConversation(api: Pick<MatchesApi, 'readConversation'>, id: string, feed: Ref<HTMLElement | null>) {
  const items = shallowRef<ConversationMessage[]>([]);
  const post = shallowRef<ConversationMessage | null>(null);
  const anchor = ref(0);
  const discussion = ref(false);
  const wholeChat = ref(false);
  const busy = ref(false);
  const failed = ref<Direction>();
  const notice = ref('');
  const older = ref(0);
  const newer = ref(0);

  async function load(direction: Direction = 'initial') {
    const initial = direction === 'initial' || direction === 'switch';
    const requestedChat = direction === 'switch' ? !wholeChat.value : wholeChat.value;
    const before = direction === 'older';
    const edge = before ? older : newer;
    if (busy.value || (!initial && !edge.value)) return;
    busy.value = true;
    failed.value = undefined;
    notice.value = '';
    try {
      const page = await api.readConversation({
        id, cursor: initial ? 0 : edge.value, newer: direction === 'newer', wholeChat: requestedChat,
      });
      const element = feed.value;
      const height = element?.scrollHeight ?? 0;
      if (initial) {
        // Older servers may return only neighbours for a deleted message.
        if (!page.anchor || !page.items.some(message => message.id === page.anchor)) {
          throw new DesktopError('Missing conversation anchor', 'NOT_FOUND');
        }
        wholeChat.value = requestedChat;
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
        else element.scrollTop = 0;
      } else if (before) element.scrollTop += element.scrollHeight - height;
    } catch (error) {
      failed.value = direction;
      notice.value = conversationNotice(error);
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

  return { items, post, anchor, discussion, wholeChat, busy, failed, notice, older, newer, load, scroll };
}
