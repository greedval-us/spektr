<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue';
import { useMatchesApi } from '../../../api/desktop.ts';
import { useConversation } from '../useConversation.ts';
import ConversationBubble from './ConversationBubble.vue';

const props = defineProps<{ capture: string; account: string }>();
defineEmits<{ details: [] }>();
const api = useMatchesApi();
const feed = useTemplateRef<HTMLElement>('feed');
const { items, post, anchor, discussion, wholeChat, busy, failed, notice, older, newer, load, scroll } =
  useConversation(api, props.capture, feed);
const rows = computed(() => post.value ? [post.value, ...items.value] : items.value);
const replies = computed(() => new Map(rows.value.map(m => [m.id, m])));
const date = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' });
const days = computed(() => rows.value.map(m => date.format(m.date * 1000)));
function jump(id: number) {
  const target = feed.value?.querySelector<HTMLElement>('[data-message="' + id + '"]');
  target?.scrollIntoView({ block: 'center' });
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    target?.animate([{ backgroundColor: '#369bec48' }, { backgroundColor: 'transparent' }], 900);
  }
}
onMounted(() => load());
</script>

<template>
  <div class="bar">
    <div>
      <b>{{ discussion && !wholeChat ? 'Комментарии' : 'Переписка' }}</b>
      <span :title="account">Сессия · <bdi>{{ account }}</bdi></span>
    </div>
    <span role="status">{{ busy ? 'Загрузка…' : '' }}</span>
    <button v-if="discussion" class="ui-button match-action" :disabled="busy" @click="load('switch')">
      {{ wholeChat ? 'Комментарии к посту' : 'Вся группа' }}
    </button>
  </div>
  <div v-if="failed" class="notice" role="alert">
    <p>{{ notice }}</p>
    <button type="button" class="ui-button action-button action-primary" @click="$emit('details')">
      Показать сохранённое сообщение
    </button>
    <button type="button" class="ui-button action-button" @click="load(failed)">Повторить</button>
  </div>
  <section v-show="rows.length" ref="feed" aria-label="Переписка" @scroll="scroll">
    <template v-for="(message, index) in rows" :key="message.id">
      <button v-if="message === items[0] && older" class="edge" :disabled="busy"
        @click="load('older')">Предыдущие сообщения</button>
      <div v-if="days[index] !== days[index - 1]" class="day">{{ days[index] }}</div>
      <ConversationBubble :capture="capture" :message="message" :reply="replies.get(message.reply)"
        :current="message.id === anchor" :original="message === post" @jump="jump" />
    </template>
    <button v-if="newer" class="edge" :disabled="busy" @click="load('newer')">Следующие сообщения</button>
  </section>
  <button v-if="anchor" class="return" @click="jump(anchor)">
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <circle cx="12" cy="12" r="7"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/>
    </svg>
    К совпадению
  </button>
</template>

<style scoped>
.notice { display: flex; gap: 6px; flex-wrap: wrap; margin-block: 6px; }
.notice p { width: 100%; margin: 0 0 6px; }
.notice button { white-space: normal; height: auto; }
.bar { display: flex; align-items: center; gap: 4px 8px; margin-bottom: 6px; flex-wrap: wrap; }
.bar div { min-width: 0; margin-right: auto; }
.bar div span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar span { display: block; color: var(--muted); font-size: .9em; }
.bar button { background: var(--accent-soft); padding: 6px 13px; border-radius: 20px; }
section {
  height: min(62dvh, 44rem); min-height: 5rem; overflow: auto; overflow-anchor: none; overscroll-behavior: contain;
  border-radius: 14px; padding: 8px clamp(8px, 2vw, 24px) 16px;
  background: linear-gradient(140deg,light-dark(#c7e4dc,#142c37),light-dark(#c9dded,#101d2b) 58%,light-dark(#d7e7d0,#142c32));
}
.day, .edge {
  display: block; width: fit-content; margin: 12px auto; border-radius: 18px;
  background: light-dark(#48665fd9,#324957); color: white; padding: 4px 13px;
  font-size: .87em; line-height: 1.45; font-weight: 550;
}
.edge, .return { border: none; font-family: inherit; cursor: pointer; }
.edge { color: var(--accent); background: var(--surface); }
.return {
  display: flex; align-items: center; justify-content: center; gap: 7px; color: var(--accent);
  width: 100%; padding: 6px 0 0; background: transparent; font-size: inherit; font-weight: 600;
}
.return:hover, .edge:hover { text-decoration: underline; }
</style>
