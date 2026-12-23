<script setup lang="ts">
import { computed, ref } from 'vue';
import { useMatchesStore } from '../stores/matches.ts';
import DetailDialog from '../../../shared/DetailDialog.vue';
import { authorKind, type AuthorProfile } from '../authorProfile.ts';
import { avatarInitials, avatarTone } from '../avatarCache.ts';
import ConversationAvatar from './ConversationAvatar.vue';

const props = defineProps<{ message: AuthorProfile }>();
const profile = defineModel<boolean>({ required: true });
const copied = ref('');
const matches = useMatchesStore();

function openMatches() {
  const { senderId, username, sender } = props.message;
  if (!senderId) return;
  profile.value = false;
  matches.openSender(senderId, username ? '@' + username : sender);
}
const kind = computed(() => authorKind(props.message.senderKind));
const name = computed(() => props.message.sender || props.message.username || kind.value);
const initials = computed(() => avatarInitials(name.value));
const tone = computed(() => avatarTone(props.message.senderId || name.value));
const full = new Intl.DateTimeFormat('ru', { dateStyle: 'long', timeStyle: 'medium' });
async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    copied.value = 'Скопировано';
  } catch {
    copied.value = 'Выделите текст и нажмите Ctrl+C';
  }
}
</script>

<template>
  <DetailDialog v-model="profile" class="author-card" title="Об авторе">
    <div class="person">
      <span class="match-avatar" :data-tone="tone"><ConversationAvatar :photo="message.avatarKey" :initials="initials" /></span>
      <div><bdi>{{ name }}</bdi><small>{{ kind }}{{ message.verified ? ' · Подтверждено Telegram' : '' }}</small></div>
    </div>
    <dl>
      <dt>Telegram ID</dt>
      <dd>{{ message.senderId || 'Недоступен' }}
        <button v-if="message.senderId" aria-label="Копировать Telegram ID" @click="copy(message.senderId)">Копировать</button></dd>
      <dt>Имя пользователя</dt>
      <dd>{{ message.username ? '@' + message.username : 'Недоступно' }}
        <button v-if="message.username" aria-label="Копировать имя пользователя" @click="copy('@' + message.username)">Копировать</button></dd>
      <template v-if="message.signature"><dt>Подпись</dt><dd><bdi>{{ message.signature }}</bdi></dd></template>
      <template v-if="Number.isFinite(message.date)">
        <dt>Сообщение<span v-if="message.id"> №{{ message.id }}</span></dt>
        <dd>{{ full.format(message.date * 1000) }}</dd>
      </template>
    </dl>
    <div role="status">{{ copied }}</div>
    <button v-if="message.senderId" type="button" class="ui-button action-button action-primary author-matches"
      @click="openMatches">Все совпадения</button>
  </DetailDialog>
</template>

<style scoped>
.author-matches { width: 100%; margin-top: 7px; }
.author-card { width: 25rem; }
.person { display: flex; align-items: center; gap: 10px; font-size: 1.18em; font-weight: 600; }
.person small { display: block; font-weight: 400; }
.person .match-avatar { width: 46px; height: 46px; font-size: 20px; }
dl { margin-block: 8px; }
dt { margin-top: 6px; }
dd { margin: 0; display: flex; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
dd button { min-height: 26px; border: 0; background: transparent; padding: 0; cursor: pointer; font: inherit; color: var(--accent); font-size: .92em; }
small, dt { color: var(--muted); font-size: .86em; }
dd button:hover { text-decoration: underline; }
</style>
