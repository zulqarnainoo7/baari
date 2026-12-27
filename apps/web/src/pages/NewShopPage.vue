<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import ShopForm from '@/components/ShopForm.vue';
import StaffBar from '@/components/StaffBar.vue';
import { api, errorText, type ShopInput } from '@/lib/api';
import { me } from '@/lib/session';

const router = useRouter();
const busy = ref(false);
const problem = ref('');

async function create(shop: ShopInput) {
  busy.value = true;
  problem.value = '';
  try {
    me.value = await api.createShop(shop);
    await router.push('/desk');
  } catch (error) {
    problem.value = errorText(error);
  }
  busy.value = false;
}
</script>

<template>
  <StaffBar />
  <main class="page max-w-xl py-10">
    <h1 class="mb-8 text-4xl sm:text-5xl">Tell us about your shop</h1>
    <ShopForm
      :start="{ name: '', minutesEach: 10, alertAhead: 3 }"
      action="Create shop"
      :busy="busy"
      @save="create"
    />
    <p role="alert" class="mt-5 font-[650] text-alarm">{{ problem }}</p>
  </main>
</template>
