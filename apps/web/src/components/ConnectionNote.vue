<script setup lang="ts">
import { computed } from 'vue';

/** An old number that looks new is worse than no number, so a lost connection is always shown. */
const props = defineProps<{ isOnline: boolean; updatedAt: number; now: number }>();

const age = computed(() => {
  const minutes = Math.floor((props.now - props.updatedAt) / 60_000);
  if (minutes < 1) return 'less than a minute ago';
  return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
});
</script>

<template>
  <p v-if="!isOnline" role="status" class="bg-tin px-5 py-3 text-center font-[650] text-white">
    No connection. This was correct {{ age }}. Trying again...
  </p>
</template>
