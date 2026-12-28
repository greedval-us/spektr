<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import ActionIcon from '../../../shared/ActionIcon.vue';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { useConversation } from '../useConversation.ts';
import ConversationBubble from './ConversationBubble.vue';

const props = defineProps<{ capture: string; account: string; title: string }>();
const open = defineModel<boolean>({ required: true });
defineEmits<{ details: [] }>();
const expanded = ref(false);
const feed = useTemplateRef<HTMLElement>('feed');
const { rows, post, anchor, discussion, chatTitle, wholeChat, busy, failed, notice, older, newer, load, scroll, reveal } =
  useConversation(useMatchesApi(), props.capture, feed);
const replies = computed(() => new Map(rows.value.map(m => [m.id, m])));
const date = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' });
const days = computed(() => rows.value.map(m => date.format(m.date * 1000)));
const modes = [
  { whole: false, label: 'Комментарии к посту', hint: 'Только ответы на один пост.' },
  { whole: true, label: 'Все сообщения группы', hint: 'Общий чат вокруг совпадения, включая другие обсуждения.' },
] as const;
const hint = computed(() => {
  if (!discussion.value) return 'Переписка вокруг найденного сообщения.';
  if (!wholeChat.value && !post.value) return 'Только комментарии. Исходный пост недоступен.';
  return modes[wholeChat.value ? 1 : 0].hint;
});
const resizeLabel = computed(() => expanded.value ? 'Вернуть обычный размер' : 'Развернуть переписку');

function jump(id: number) {
  const target = reveal(id);
  if (!target) return;
  feed.value?.focus({ preventScroll: true });
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    target.animate([{ backgroundColor: '#369bec48' }, { backgroundColor: 'transparent' }], 900);
  }
}
onMounted(() => load());
</script>

<template>
  <DetailDialog v-model="open" class="conversation-dialog" :class="{ expanded }" wide :title="chatTitle || title || 'Переписка'">
    <div class="bar">
      <div v-if="discussion" class="modes" role="group" aria-label="Какие сообщения показывать">
        <button v-for="mode in modes" :key="mode.label" type="button" class="ui-button"
          :data-scope="mode.whole ? 'group' : 'thread'" :aria-pressed="wholeChat === mode.whole"
          :aria-disabled="busy" :title="mode.hint" @click="wholeChat !== mode.whole && load('switch')">
          {{ mode.label }}
        </button>
      </div>
      <div class="context" role="status">
        <span v-if="busy">Загрузка сообщений…</span>
        <span v-if="anchor" :class="{ pending: busy }">{{ hint }}</span>
      </div>
      <button type="button" class="ui-button tool-icon resize" :title="resizeLabel" :aria-label="resizeLabel"
        @click="expanded = !expanded">
        <svg v-if="expanded" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>
        </svg>
        <ActionIcon v-else name="expand" />
      </button>
    </div>
    <div v-if="failed" class="notice" role="alert">
      <p>{{ notice }}</p>
      <button type="button" class="ui-button action-button action-primary" @click="$emit('details')">
        Показать сохранённое сообщение
      </button>
      <button type="button" class="ui-button action-button" @click="load(failed)">Повторить</button>
    </div>
    <section v-show="rows.length" ref="feed" tabindex="0" :aria-busy="busy"
      :aria-label="discussion ? (wholeChat ? 'Сообщения группы' : 'Комментарии к посту') : 'Переписка'" @scroll="scroll">
      <template v-for="(message, index) in rows" :key="message.id">
        <button v-if="index === (post ? 1 : 0) && older" type="button" class="edge" :disabled="busy"
          @click="load('older')">Загрузить предыдущие</button>
        <div v-if="days[index] !== days[index - 1]" class="day">{{ days[index] }}</div>
        <ConversationBubble :capture="capture" :message="message" :reply="replies.get(message.reply)"
          :current="message.id === anchor" :original="message === post" @jump="jump" />
      </template>
      <button v-if="newer" type="button" class="edge" :disabled="busy" @click="load('newer')">Загрузить следующие</button>
    </section>
    <div v-if="anchor" class="navigation">
      <span :title="account">Сессия · <bdi>{{ account }}</bdi></span>
      <button v-if="post" type="button" class="ui-button jump-post" @click="jump(post.id)">
        <span aria-hidden="true">↑</span> Показать исходный пост
      </button>
      <button type="button" class="ui-button return" title="Прокрутить к найденному сообщению" @click="jump(anchor)">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="12" cy="12" r="7"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/>
        </svg>
        К совпадению
      </button>
    </div>
  </DetailDialog>
</template>

<style scoped>
.notice { display: flex; gap: 6px; flex-wrap: wrap; margin-block: 6px; }
.notice p { width: 100%; margin: 0 0 6px; }
.notice button { white-space: normal; height: auto; }
.bar, .navigation { display: flex; align-items: center; gap: 6px; }
.bar { flex-wrap: wrap; row-gap: 0; margin-bottom: 6px; }
.resize { flex: none; margin-inline-start: auto; }
.modes { display: grid; grid-template-columns: 1fr 1fr; padding: 3px; border-radius: 10px; background: var(--segment); }
.modes button { padding: 6px 12px; line-height: 1.25; font-weight: 550; color: var(--muted); }
.modes button[aria-pressed=true] { color: var(--accent); background: var(--selected); box-shadow: var(--shadow-control); }
.modes button[aria-disabled=true] { cursor: progress; }
.modes button:focus-visible { outline-offset: 0; }
.context { flex: 1; display: grid; color: var(--muted); font-size: .93em; }
.modes + .context { order: 1; flex-basis: 100%; margin-top: 5px; }
.context span { grid-area: 1 / 1; }
.context .pending { visibility: hidden; }
.context:empty { display: none; }
section {
  flex: 1 1 auto; height: min(68dvh, 52rem); min-height: 5rem; overflow: auto;
  overflow-anchor: none; overscroll-behavior: contain; scrollbar-gutter: stable;
  border-radius: 12px; padding: 8px clamp(8px, 2vw, 24px) 16px;
  background: linear-gradient(140deg,light-dark(#c7e4dc,#142c37),light-dark(#c9dded,#101d2b) 58%,light-dark(#d7e7d0,#142c32));
}
section:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.day, .edge {
  display: block; width: fit-content; margin: 12px auto; border-radius: 18px;
  background: light-dark(#48665fd9,#324957); color: white; padding: 4px 13px;
  font-size: .87em; line-height: 1.45; font-weight: 550;
}
.edge { border: none; color: var(--accent); background: var(--surface); cursor: pointer; }
.edge:hover { text-decoration: underline; }
.navigation { padding-top: 8px; justify-content: end; }
.navigation > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); margin-right: auto; }
.navigation button { color: var(--accent); font-weight: 550; gap: 6px; padding: 5px 10px; }
.navigation button svg { flex: none; }
.return { background: var(--accent-soft); }
@container modal (max-width: 34rem) {
  .modes { flex: 1; min-width: 0; }
  .modes button, .navigation button { padding-inline: 5px; font-size: .93em; }
  .navigation:has(.jump-post) > span { display: none; }
  .navigation:has(.jump-post) button { flex: 1; }
}
@media (max-height: 400px) {
  .context { font-size: .85em; }
  .bar { margin-bottom: 3px; }
  .modes + .context { margin-top: 3px; }
  .navigation { padding-top: 4px; }
}
</style>
