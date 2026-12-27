<script setup lang="ts">
import { onErrorCaptured, ref } from 'vue';
import { useRouter } from 'vue-router';
import { errorText } from './lib/api';

const problem = ref('');
const router = useRouter();

// Reached when a page cannot even start, for example without a connection.
router.onError((error) => (problem.value = errorText(error)));
onErrorCaptured((error) => {
  problem.value = errorText(error);
  return true;
});
router.afterEach(() => (problem.value = ''));
const reload = () => location.reload();
</script>

<template>
  <main v-if="problem" class="page py-24">
    <h1 class="text-4xl">This page could not open</h1>
    <p class="mt-4 mb-8 text-lg">{{ problem }}</p>
    <button type="button" class="btn btn-main" @click="reload">Load again</button>
  </main>
  <RouterView v-else :key="$route.path" />
</template>
