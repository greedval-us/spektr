<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ConversationMessage } from '../../../api/types.ts';
import AuthorCard from './AuthorCard.vue';
import { authorKind } from '../authorProfile.ts';
import { avatarInitials, avatarTone } from '../avatarCache.ts';
import ConversationAvatar from './ConversationAvatar.vue';
import ConversationAttachment from './ConversationAttachment.vue';

const props = defineProps<{
  capture: string; message: ConversationMessage; reply?: ConversationMessage | undefined;
  current: boolean; original: boolean;
}>();
const emit = defineEmits<{ jump: [id: number] }>();
const profile = ref(false);
const kind = computed(() => authorKind(props.message.senderKind));
const name = computed(() => props.message.sender || props.message.username || kind.value);
const initials = computed(() => avatarInitials(name.value));
const tone = computed(() => avatarTone(props.message.senderId || name.value));
const time = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });
const full = new Intl.DateTimeFormat('ru', { dateStyle: 'long', timeStyle: 'medium' });
function showProfile() { profile.value = true; }
</script>

<template>
  <article :data-tone="tone" :data-message="message.id" :class="{ mine: message.outgoing }"
    :aria-current="current ? 'true' : undefined">
    <button v-if="!message.outgoing" class="avatar" :aria-label="'Об авторе · ' + name" @click="showProfile">
      <ConversationAvatar :photo="message.avatarKey" :initials="initials" />
    </button>
    <div class="bubble">
      <div class="byline">
        <button class="author" aria-haspopup="dialog" @click="showProfile">
          <bdi>{{ name }}</bdi>
          <span v-if="message.verified" class="verified" title="Подтверждено Telegram">✓</span>
        </button>
        <small v-if="message.senderKind && message.senderKind !== 'user'">{{ kind }}</small>
        <small v-if="message.outgoing">Вы</small>
        <strong v-if="current">Совпадение</strong>
        <strong v-else-if="original">Исходный пост</strong>
      </div>
      <div v-if="message.username || message.senderId" class="identity">
        <button v-if="message.username" title="Об авторе" @click="showProfile">@{{ message.username }}</button>
        <span v-if="message.senderId">ID {{ message.senderId }}</span>
      </div>
      <button v-if="message.reply" class="quote" :disabled="!reply"
        :title="reply ? 'Перейти к сообщению' : 'Сообщения нет в загруженной переписке'" @click="emit('jump', message.reply)">
        <bdi>{{ reply?.sender || 'В ответ на №' + message.reply }}</bdi>
        <span v-if="reply" dir="auto">{{ reply.text || reply.filename || (reply.photo ? 'Фото' : 'Вложение') }}</span>
      </button>
      <ConversationAttachment v-if="message.photo || message.filename" :capture="capture" :message="message" />
      <div class="body" dir="auto">{{ message.text || (!message.photo && !message.filename ? 'Вложение' : '') }}</div>
      <footer>
        <bdi v-if="message.signature">{{ message.signature }}</bdi>
        <span v-if="message.editedAt" :title="full.format(message.editedAt * 1000)">изменено</span>
        <time :title="full.format(message.date * 1000)">{{ time.format(message.date * 1000) }}</time>
      </footer>
    </div>
    <AuthorCard v-if="profile" v-model="profile" :message="message" />
  </article>
</template>

<style scoped>
article {
  --ink: light-dark(#12699d, #7ac8ff); --avatar: #2588cf;
  display: flex; align-items: end; gap: 8px; margin: 6px 0;
}
[data-tone="1"] { --ink: light-dark(#9a4930,#ffab86); --avatar: #df774e; }
[data-tone="2"] { --ink: light-dark(#7152b3,#c7a6ff); --avatar: #9271d9; }
[data-tone="3"] { --ink: light-dark(#14725a,#68dfc5); --avatar: #239e83; }
[data-tone="4"] { --ink: light-dark(#af3967,#ff9dc9); --avatar: #d95990; }
[data-tone="5"] { --ink: light-dark(#3758a7,#99baff); --avatar: #5d78cf; }
button:not(.ui-button) { border: none; background: none; padding: 0; font: inherit; color: inherit; cursor: pointer; }
.avatar, button.avatar {
  width: 36px; height: 36px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center;
  background: linear-gradient(155deg, color-mix(in srgb, var(--avatar), white 22%), var(--avatar));
  color: white; font-size: 14px; font-weight: 650; user-select: none;
}
.bubble {
  --paper: light-dark(#fff, #202f40);
  min-width: 0; max-width: min(78%, 580px); padding: 8px 13px 6px;
  background: var(--paper); border-radius: 15px 15px 15px 4px; box-shadow: 0 1px 2px #082b4526;
}
.mine { justify-content: end; }
.mine .bubble { --paper: light-dark(#e3ffca,#295476); border-radius: 15px 15px 4px 15px; }
[aria-current] .bubble { box-shadow: 0 0 0 2px light-dark(#188cc8,#77caff), 0 3px 12px #10577626; }
.byline, .identity, footer { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 9px; }
.byline .author { color: var(--ink); font-weight: 650; text-align: start; }
.author:hover, .identity button:hover { text-decoration: underline; }
.verified { background: #198ad5; color: white; border-radius: 50%; padding: 0 3px; font-size: 11px; }
small, .identity, footer { color: light-dark(#556978,#bbcedd); font-size: .86em; }
strong { color: light-dark(#06689f,#8ed2ff); font-size: .82em; margin-left: auto; }
.identity { margin-bottom: 4px; }
.identity button { color: var(--ink); }
.body { white-space: pre-wrap; line-height: 1.42; font-size: 1.06em; }
footer { justify-content: end; font-size: .8em; }
button.quote {
  display: grid; text-align: start; width: 100%; padding: 4px 8px; margin: 6px 0;
  border-radius: 5px; border-left: 3px solid var(--ink); background: color-mix(in srgb,var(--ink) 9%,transparent);
  font-size: .93em; min-width: 0; grid-template-columns: minmax(0,1fr);
}
.quote:enabled:hover { background: color-mix(in srgb, var(--ink) 18%, transparent); }
.quote:disabled { cursor: default; }
.quote bdi { color: var(--ink); font-weight: 600; }
.quote span { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
@media (max-width: 550px) {
  .bubble { max-width: calc(100% - 40px); padding: 7px 10px; }
  button.avatar { width: 30px; height: 30px; font-size: 12px; }
}
</style>
