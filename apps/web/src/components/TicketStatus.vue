<script setup lang="ts">
import { type Board, describeWait, findPlace } from '@baari/queue';
import { computed } from 'vue';

/** The answer to the only question a visitor has: how long until it is my turn? */
const props = defineProps<{ board: Board; number: number; alertAhead: number; now: number }>();

const place = computed(() => findPlace(props.board, props.number, props.now));
const title = computed(() => {
  const { isNow, ahead } = place.value;
  if (isNow) return "It's your turn";
  if (ahead === 0) return 'You are next';
  return ahead === 1 ? '1 person before you' : `${ahead} people before you`;
});
const isClose = computed(() => place.value.ahead !== null && place.value.ahead <= props.alertAhead);
</script>

<template>
  <div>
    <p class="text-3xl leading-tight font-[750] [font-stretch:112%] sm:text-4xl">{{ title }}</p>
    <p v-if="place.isNow" class="mt-2 text-lg">Please go in now.</p>
    <template v-else>
      <p v-if="board.status === 'paused'" class="mt-2 text-lg">
        The queue is on a break. {{ board.note }}
      </p>
      <p v-else-if="place.minutes !== null" class="mt-2 text-lg">
        {{ describeWait(place.minutes) }}
      </p>
      <p
        v-if="isClose"
        class="mt-3 inline-block rounded-full bg-marigold px-4 py-1.5 font-[650] text-tin"
      >
        Please come back now
      </p>
    </template>
  </div>
</template>
