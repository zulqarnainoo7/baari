<script setup lang="ts">
import { useRouter } from 'vue-router';
import { api, IS_DEMO } from '@/lib/api';
import { me } from '@/lib/session';

const router = useRouter();

async function signOut() {
  await api.signOut();
  me.value = null;
  await router.push('/');
}
</script>

<template>
  <header class="page flex flex-wrap items-center gap-x-6 gap-y-1 py-4 print:hidden">
    <RouterLink to="/" class="text-xl font-[800] [font-stretch:118%]">Baari</RouterLink>
    <nav v-if="me?.shop" aria-label="Pages" class="flex flex-wrap gap-x-5 font-[600]">
      <RouterLink class="link" to="/desk">Desk</RouterLink>
      <RouterLink class="link" to="/poster">Poster</RouterLink>
      <RouterLink class="link" :to="`/tv/${me.shop.code}`" target="_blank"
        >Waiting room screen</RouterLink
      >
      <RouterLink v-if="me.role === 'owner'" class="link" to="/settings">Settings</RouterLink>
    </nav>
    <button v-if="!IS_DEMO" type="button" class="link ml-auto font-[600]" @click="signOut">
      Sign out
    </button>
    <span v-else class="ml-auto text-soft">Demo with invented people</span>
  </header>
</template>

<style scoped>
.link {
  display: inline-block;
  padding-block: 8px;
  color: var(--soft);
}
.link:hover,
.link.router-link-active {
  color: var(--ink);
}
.link.router-link-active {
  box-shadow: inset 0 -3px var(--marigold);
}
</style>
