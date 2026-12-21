<script setup lang="ts">
import { provide } from 'vue';
import { AvatarCache, avatarCacheKey } from '../avatarCache.ts';
import { useMatchesApi } from '../../../api/desktop.ts';
import ConnectionPrompt from '../../../layout/ConnectionPrompt.vue';
import { pages } from '../../../resources/navigation.ts';
import { queueText } from '../../../resources/targets.js';
import MatchTabs from './MatchTabs.vue';
import { useMatchesStore } from '../stores/matches.ts';
import MatchesPanel from './MatchesPanel.vue';
import type { Access } from '../../../api/types.ts';

const store = useMatchesStore();
provide(avatarCacheKey, new AvatarCache(useMatchesApi()));
defineProps<{ access: Access | null; restoring: boolean }>();
defineEmits<{ 'open-connection': [] }>();
</script>

<template>
  <section class="page matches-page" aria-labelledby="matches-heading">
    <h1 id="matches-heading" class="page-title">{{ pages.matches.label }}</h1>
    <div class="surface-panel workspace-panel">
      <template v-if="access?.configured">
        <MatchTabs />
        <p v-if="store.storageError" class="field-hint server-error" role="alert">{{ store.storageError }}</p>
        <MatchesPanel :key="store.active.id" />
      </template>
      <ConnectionPrompt v-else-if="access && !restoring" :access="access" @connect="$emit('open-connection')" />
      <p v-else class="field-hint" role="status">{{ queueText.checking }}</p>
    </div>
  </section>
</template>
