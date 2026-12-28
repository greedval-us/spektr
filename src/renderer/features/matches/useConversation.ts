import { computed, nextTick, ref, shallowRef, type Ref } from 'vue';
import { DesktopError } from '../../api/telegram.ts';
import type { ConversationMessage, MatchesApi } from '../../api/types.ts';
import { conversationNotice } from './conversationNotice.ts';

type Direction = 'initial' | 'switch' | 'older' | 'newer';

export function useConversation(api: Pick<MatchesApi, 'readConversation'>, id: string, feed: Ref<HTMLElement | null>) {
  const items = shallowRef<ConversationMessage[]>([]);
  const post = shallowRef<ConversationMessage | null>(null);
  const rows = computed(() => post.value ? [post.value, ...items.value] : items.value);
  const chatTitle = ref('');
  const anchor = ref(0);
  const discussion = ref(false);
  const wholeChat = ref(false);
  const busy = ref(false);
  const failed = ref<Direction>();
  const notice = ref('');
  const older = ref(0);
  const newer = ref(0);

  let lastTop = 0;

  function reveal(id: number) {
    const pane = feed.value;
    if (!pane) return;
    const target = pane.querySelector<HTMLElement>('[data-message="' + id + '"]');
    if (target) {
      const box = target.getBoundingClientRect();
      const inset = Math.max(12, (pane.clientHeight - box.height) / 2);
      pane.scrollTop += box.top - pane.getBoundingClientRect().top - inset;
    }
    // Programmatic jumps must not start paging or move the reader away from the post.
    lastTop = pane.scrollTop;
    return target;
  }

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
      const original = before && post.value && element?.querySelector('[data-message="' + post.value.id + '"]');
      const readingPost = original && element && original.getBoundingClientRect().bottom > element.getBoundingClientRect().top;
      if (anchor.value && page.anchor !== anchor.value) {
        throw new DesktopError('Conversation anchor changed', 'NOT_FOUND');
      }
      if (initial) {
        // Older servers may return only neighbours for a deleted message.
        if (!page.anchor || !page.items.some(message => message.id === page.anchor)) {
          throw new DesktopError('Missing conversation anchor', 'NOT_FOUND');
        }
        chatTitle.value = page.chatTitle?.trim() ?? '';
        wholeChat.value = requestedChat;
        anchor.value = page.anchor;
        discussion.value = page.discussion;
        // The root may occur in both fields. Keep it out of the reply paging boundaries.
        post.value = requestedChat || page.post?.id === page.anchor ? null : page.post;
        older.value = page.oldest;
        newer.value = page.newest;
        items.value = page.items.filter(m => m.id !== post.value?.id);
      } else {
        const next = before ? page.oldest : page.newest;
        edge.value = (before ? next < edge.value : next > edge.value) ? next : 0;
        const boundary = before ? items.value.at(0) : items.value.at(-1);
        const added = page.items.filter(m => m.id !== post.value?.id &&
          (!boundary || (before ? m.id < boundary.id : m.id > boundary.id)));
        items.value = before ? [...added, ...items.value] : [...items.value, ...added];
      }
      await nextTick();
      if (!element) return;
      if (initial) reveal(anchor.value);
      else if (before && !readingPost) element.scrollTop += element.scrollHeight - height;
      lastTop = element.scrollTop;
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
    const delta = el.scrollTop - lastTop;
    lastTop = el.scrollTop;
    if (delta < 0 && el.scrollTop < 100 && older.value) void load('older');
    else if (delta > 0 && el.scrollHeight - el.clientHeight - el.scrollTop < 100 && newer.value) void load('newer');
  }

  return { items, rows, post, chatTitle, reveal, anchor, discussion, wholeChat, busy, failed, notice, older, newer, load, scroll };
}
