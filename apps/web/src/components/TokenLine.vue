<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type { TokenScene } from '@/lib/token-scene';
import TokenDisc from './TokenDisc.vue';

/** The line of tokens on the home page. Flat discs are shown until (or instead of) the 3D scene. */
const props = defineProps<{ numbers: number[]; mine: number }>();

const canvas = ref<HTMLCanvasElement | null>(null);
const scene = shallowRef<TokenScene | null>(null);
let isGone = false;

onMounted(async () => {
  try {
    const { createTokenScene } = await import('@/lib/token-scene');
    await document.fonts.load("800 80px 'Archivo Variable'");
    if (isGone || !canvas.value) return;
    scene.value = createTokenScene(canvas.value, props.mine);
    scene.value.show(props.numbers);
  } catch {
    // No WebGL on this device: the flat discs stay.
  }
});
watch(
  () => props.numbers,
  (numbers) => scene.value?.show(numbers),
);
onBeforeUnmount(() => {
  isGone = true;
  scene.value?.destroy();
});
</script>

<template>
  <div class="relative h-48 sm:h-72" aria-hidden="true">
    <canvas
      ref="canvas"
      class="absolute inset-0 size-full transition-opacity duration-500"
      :class="scene ? 'opacity-100' : 'opacity-0'"
    />
    <div v-if="!scene" class="page flex h-full items-end gap-4 overflow-hidden pb-1">
      <TokenDisc v-for="number in numbers" :key="number" :number="number" size="110px" />
    </div>
  </div>
</template>
