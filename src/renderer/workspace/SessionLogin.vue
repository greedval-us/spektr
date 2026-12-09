<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { ACCOUNT_NAME_PATTERN, PHONE_NUMBER_PATTERN, TELEGRAM_LIMIT } from '../../shared/config/telegram.js';
import { loginFields as fields, loginText } from '../resources/sessions.js';
import { actions } from '../resources/workspace.js';

const emit = defineEmits(['connected', 'cancel']);
const name = ref('');
const phone = ref('');
const challenge = ref('');
const answer = ref('');
const nameInput = ref(null);
const answerInput = ref(null);
const busy = ref(false);
const cancelling = ref(false);
const error = ref('');
let active = false;
let attempt = 0;

async function advance() {
  if (busy.value || cancelling.value) return;
  const current = ++attempt;
  busy.value = true;
  active = true;
  error.value = '';
  try {
    const api = window.spektrTelegram;
    const reply = challenge.value
      ? api.answerLogin({ value: answer.value })
      : api.startLogin({ accountName: name.value, phoneNumber: phone.value });
    answer.value = '';
    const step = await reply;
    if (attempt !== current) return;
    if (step.connected) {
      active = false;
      emit('connected', step.connected.accountName);
      return;
    }
    challenge.value = step.challenge.kind;
    busy.value = false;
    await nextTick();
    answerInput.value?.focus();
  } catch (cause) {
    if (attempt !== current) return;
    // An invalid answer can be rejected before it reaches the open login stream.
    active = false;
    await window.spektrTelegram.cancelLogin().catch(() => {});
    if (attempt !== current) return;
    challenge.value = '';
    error.value = cause.message;
  } finally {
    if (attempt === current) busy.value = false;
  }
}

async function cancel() {
  if (cancelling.value) return;
  const current = ++attempt;
  cancelling.value = true;
  try {
    if (active) await window.spektrTelegram.cancelLogin();
    active = false;
    if (current === attempt) emit('cancel');
  } catch (cause) {
    if (current !== attempt) return;
    error.value = cause.message;
    busy.value = false;
  } finally {
    cancelling.value = false;
  }
}

onMounted(() => nameInput.value?.focus());
onBeforeUnmount(() => {
  ++attempt;
  if (active && !cancelling.value) window.spektrTelegram.cancelLogin().catch(() => {});
});
</script>

<template>
  <form class="workspace-form" aria-labelledby="session-login-heading" @submit.prevent="advance">
    <h2 id="session-login-heading" class="appearance-title">{{ loginText.title }}</h2>
    <div v-if="!challenge" class="workspace-fields">
      <label class="preference-label">{{ loginText.name }}
        <input id="session-name" ref="nameInput" v-model.trim="name" class="server-input" :maxlength="TELEGRAM_LIMIT.accountNameBytes"
          :placeholder="loginText.nameExample" :pattern="ACCOUNT_NAME_PATTERN" :title="loginText.nameHint"
          autocapitalize="off" autocomplete="off" required :disabled="busy" />
      </label>
      <label class="preference-label">{{ loginText.phone }}
        <input id="session-phone" v-model.trim="phone" type="tel" class="server-input" :placeholder="loginText.phoneExample"
          :pattern="PHONE_NUMBER_PATTERN" :title="loginText.phoneHint" autocomplete="tel" required :disabled="busy" />
      </label>
    </div>
    <label v-else :key="challenge" class="preference-label">{{ fields[challenge].label }}
      <input id="session-answer" ref="answerInput" v-model="answer" class="server-input"
        :type="fields[challenge].type" :inputmode="fields[challenge].mode" :autocomplete="fields[challenge].autocomplete"
        required :disabled="busy" />
    </label>
    <p v-if="error" class="field-hint server-error" role="alert">{{ error }}</p>
    <div class="server-actions">
      <button id="session-continue" type="submit" class="ui-button action-button action-primary" :disabled="busy || cancelling">
        {{ busy ? loginText.busy : challenge ? loginText.confirm : loginText.continue }}
      </button>
      <button type="button" class="ui-button action-button" :disabled="cancelling" @click="cancel">{{ actions.cancel }}</button>
    </div>
  </form>
</template>
