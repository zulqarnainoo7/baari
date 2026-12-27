<script setup lang="ts">
import type { PublicShop } from '@baari/queue';
import { computed, ref, watch } from 'vue';
import ConnectionNote from '@/components/ConnectionNote.vue';
import TokenDisc from '@/components/TokenDisc.vue';
import { api } from '@/lib/api';
import { useLive, useNow } from '@/lib/live';

const props = defineProps<{ code: string }>();
const time = useNow();
const {
  data: shop,
  isOnline,
  updatedAt,
} = useLive<PublicShop>((watcher) => api.watchShop(props.code, watcher));
const board = computed(() => shop.value?.board ?? null);

const canSpeak = 'speechSynthesis' in window;
const hasVoice = ref(false);

function say(text: string) {
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = 'en';
  speech.rate = 0.85;
  speechSynthesis.speak(speech);
}

/** Browsers allow sound only after a click, so somebody has to press this once. */
function turnOnVoice() {
  hasVoice.value = true;
  say('Voice is on.');
}

watch(
  () => board.value?.now,
  (number, before) => {
    if (hasVoice.value && number && number !== before)
      say(`Token number ${number}. Please come in.`);
  },
);
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <ConnectionNote :is-online="isOnline" :updated-at="updatedAt" :now="time" />
    <main v-if="shop" class="flex grow flex-col">
      <header class="flex items-center justify-between gap-4 px-[4vw] pt-[3vh]">
        <h1 class="text-[clamp(1.3rem,3vw,3rem)] break-words">{{ shop.name }}</h1>
        <button v-if="canSpeak && !hasVoice" type="button" class="btn" @click="turnOnVoice">
          Turn on voice
        </button>
      </header>

      <div
        v-if="!board"
        class="grid grow place-items-center text-[clamp(2rem,6vw,6rem)] font-[750]"
      >
        Closed
      </div>
      <template v-else>
        <div class="flex grow items-center justify-center gap-[4vw] px-[4vw] py-[3vh]">
          <Transition name="flip" mode="out-in">
            <TokenDisc :key="board.now ?? 0" :number="board.now" size="min(52vh, 46vw)" />
          </Transition>
          <p class="text-[clamp(1.6rem,5vw,5.5rem)] leading-[1.05] font-[750] [font-stretch:112%]">
            {{
              board.status === 'paused'
                ? (board.note ?? 'On a break')
                : board.now
                  ? 'Please come in'
                  : 'Starting soon'
            }}
          </p>
        </div>
        <footer
          class="flex items-baseline gap-[3vw] overflow-hidden border-t-[1.6vh] border-gloss-line bg-gloss px-[4vw] py-[3vh] text-white"
        >
          <span class="text-[clamp(1.2rem,2.6vw,2.8rem)] font-[650]">Next</span>
          <span
            v-for="number in board.waiting.slice(0, 7)"
            :key="number"
            class="numeral text-[clamp(2rem,6vw,6.5rem)] first-of-type:text-white"
          >
            {{ number }}
          </span>
          <span v-if="!board.waiting.length" class="text-[clamp(1.2rem,2.6vw,2.8rem)]">
            Nobody is waiting
          </span>
        </footer>
      </template>
    </main>
  </div>
</template>

<style scoped>
/* The token turns around like a coin, so people notice that the number changed. */
.flip-enter-active,
.flip-leave-active {
  transition: transform 0.28s ease-in;
}
.flip-enter-active {
  transition-timing-function: ease-out;
}
.flip-enter-from {
  transform: perspective(900px) rotateY(-90deg);
}
.flip-leave-to {
  transform: perspective(900px) rotateY(90deg);
}
@media (prefers-reduced-motion: reduce) {
  .flip-enter-active,
  .flip-leave-active {
    transition: none;
  }
}
</style>
