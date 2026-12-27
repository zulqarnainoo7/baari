<script setup lang="ts">
/** An enamel token, like the ones that hang at a clinic reception. */
defineProps<{ number: number | null; size: string }>();
</script>

<template>
  <span class="disc numeral" :style="{ '--size': size }">{{ number ?? '–' }}</span>
</template>

<style scoped>
.disc {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  background: var(--marigold);
  color: var(--tin);
  font-size: calc(var(--size) * 0.4);
  box-shadow:
    inset 0 0 0 calc(var(--size) * 0.045) var(--marigold),
    inset 0 0 0 calc(var(--size) * 0.06) var(--tin),
    0 calc(var(--size) * 0.03) 0 #b57d0d;
}
.disc::before {
  content: '';
  position: absolute;
  top: 11%;
  width: 7%;
  height: 7%;
  border-radius: 50%;
  background: var(--tin);
}
</style>
