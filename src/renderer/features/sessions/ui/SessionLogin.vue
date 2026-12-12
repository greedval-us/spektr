<script setup lang="ts">
import { nextTick, onMounted, useTemplateRef } from 'vue';
import { ACCOUNT_NAME_PATTERN, PHONE_NUMBER_PATTERN, TELEGRAM_LIMIT } from '../../../../shared/config/telegram.js';
import { loginFields as fields, loginText } from '../../../resources/sessions.js';
import { actions } from '../../../resources/workspace.js';
import { useLoginApi } from '../../../api/desktop.ts';
import type { ConnectedSession } from '../../../api/types.ts';
import { useSessionLogin } from '../useSessionLogin.ts';

const emit = defineEmits<{ connected: [account: ConnectedSession]; cancel: [] }>();
const nameInput = useTemplateRef<HTMLInputElement>('nameInput');
const answerInput = useTemplateRef<HTMLInputElement>('answerInput');
const { name, phone, challenge, answer, busy, cancelling, error, advance, cancel } =
  useSessionLogin(useLoginApi(), account => emit('connected', account), () => emit('cancel'));

async function submit() {
  if (!await advance()) return;
  await nextTick();
  answerInput.value?.focus();
}

onMounted(() => nameInput.value?.focus());
</script>

<template>
  <form class="workspace-form" aria-labelledby="session-login-heading" @submit.prevent="submit">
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
