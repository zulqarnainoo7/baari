<script setup lang="ts">
import { reactive } from 'vue';
import type { ShopInput } from '@/lib/api';

const props = defineProps<{ start: ShopInput; action: string; busy: boolean }>();
const emit = defineEmits<{ save: [shop: ShopInput] }>();
const shop = reactive({ ...props.start });
</script>

<template>
  <form class="space-y-5" @submit.prevent="emit('save', { ...shop })">
    <div>
      <label for="shop-name" class="mb-1.5 block font-[650]">Name visitors will see</label>
      <input
        id="shop-name"
        v-model.trim="shop.name"
        class="field"
        required
        maxlength="80"
        placeholder="Dr. Ahmed Clinic"
      />
    </div>
    <div>
      <label for="minutes" class="mb-1.5 block font-[650]">Minutes one visit usually takes</label>
      <input
        id="minutes"
        v-model.number="shop.minutesEach"
        class="field max-w-32"
        type="number"
        required
        min="1"
        max="240"
      />
      <p class="mt-1.5 text-soft">After 3 visits, Baari measures the real time instead.</p>
    </div>
    <div>
      <label for="ahead" class="mb-1.5 block font-[650]">
        Call visitors back when this many people are before them
      </label>
      <input
        id="ahead"
        v-model.number="shop.alertAhead"
        class="field max-w-32"
        type="number"
        required
        min="1"
        max="20"
      />
    </div>
    <button type="submit" class="btn btn-main" :disabled="busy">{{ action }}</button>
  </form>
</template>
