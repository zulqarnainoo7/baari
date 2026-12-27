<script setup lang="ts">
import { describeWait, type PublicShop } from '@baari/queue';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import ConnectionNote from '@/components/ConnectionNote.vue';
import { api, ApiError, errorText } from '@/lib/api';
import { useLive, useNow } from '@/lib/live';
import { forgetTicket, recallTicket, rememberTicket } from '@/lib/my-ticket';

const props = defineProps<{ code: string }>();
const router = useRouter();
const now = useNow();
const {
  data: shop,
  isOnline,
  updatedAt,
} = useLive<PublicShop>((watcher) => api.watchShop(props.code, watcher));

const name = ref('');
const busy = ref(false);
const problem = ref('');
const isUnknown = ref(false);

const board = computed(() => shop.value?.board ?? null);
const wait = computed(() => {
  if (!board.value) return '';
  const { waiting, minutesEach, now: current } = board.value;
  return describeWait((waiting.length + (current === null ? 0 : 1)) * minutesEach);
});

onMounted(async () => {
  const secret = recallTicket(props.code);
  if (secret) {
    try {
      const { state } = await api.ticket(secret);
      if (state === 'waiting' || state === 'serving') return router.replace(`/t/${secret}`);
      forgetTicket(props.code);
    } catch {
      forgetTicket(props.code);
    }
  }
  try {
    await api.shop(props.code);
  } catch (error) {
    isUnknown.value = error instanceof ApiError && error.status === 404;
  }
});

async function join() {
  busy.value = true;
  problem.value = '';
  try {
    const { secret } = await api.join(props.code, name.value);
    rememberTicket(props.code, secret);
    await router.replace(`/t/${secret}`);
  } catch (error) {
    problem.value = errorText(error);
  }
  busy.value = false;
}
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <ConnectionNote v-if="!isUnknown" :is-online="isOnline" :updated-at="updatedAt" :now="now" />
    <main v-if="isUnknown" class="page max-w-lg py-16">
      <h1 class="text-4xl">This queue does not exist</h1>
      <p class="mt-4 text-lg text-soft">Check the link, or scan the QR code at the desk again.</p>
    </main>
    <main v-else-if="!shop" class="page max-w-lg py-16 text-soft">Loading...</main>
    <template v-else>
      <header class="page max-w-lg pt-12 pb-8">
        <h1 class="text-4xl break-words sm:text-5xl">{{ shop.name }}</h1>
        <p v-if="board" class="mt-5 text-lg text-soft">
          <template v-if="board.status === 'paused'">
            The queue is on a break. {{ board.note }} You can still get a token.
          </template>
          <template v-else-if="!board.waiting.length && board.now === null">
            Nobody is waiting.
          </template>
          <template v-else>
            {{ board.waiting.length === 1 ? '1 person is' : `${board.waiting.length} people are` }}
            waiting. {{ wait }} for a new token.
          </template>
        </p>
      </header>
      <main class="grow border-t-[10px] border-gloss-line bg-gloss text-white">
        <form v-if="board" class="page max-w-lg space-y-5 py-10" @submit.prevent="join">
          <div>
            <label for="name" class="mb-1.5 block text-lg font-[650]">Your first name</label>
            <input
              id="name"
              v-model.trim="name"
              class="field text-lg"
              required
              maxlength="40"
              autocomplete="given-name"
            />
            <p class="mt-2 text-white/85">
              Only the reception sees it. It is deleted when the queue closes.
            </p>
          </div>
          <button type="submit" class="btn btn-gold w-full text-lg" :disabled="busy || !isOnline">
            {{ busy ? 'Getting your token...' : 'Get my token' }}
          </button>
          <p role="alert" class="font-[650]">{{ problem }}</p>
        </form>
        <div v-else class="page max-w-lg py-10">
          <h2 class="text-2xl">The queue is closed now</h2>
          <p class="mt-3 text-white/85">
            Keep this page open. The button appears here when the queue opens.
          </p>
        </div>
      </main>
    </template>
  </div>
</template>
