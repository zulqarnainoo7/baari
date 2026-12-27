<script setup lang="ts">
import { findPlace, type MyTicket, type PublicConfig, type PublicShop } from '@baari/queue';
import { computed, onMounted, onScopeDispose, ref, shallowRef, watch } from 'vue';
import AlertChoices from '@/components/AlertChoices.vue';
import ConnectionNote from '@/components/ConnectionNote.vue';
import TicketStatus from '@/components/TicketStatus.vue';
import TokenDisc from '@/components/TokenDisc.vue';
import { api, ApiError, errorText } from '@/lib/api';
import { useNow } from '@/lib/live';
import { forgetTicket } from '@/lib/my-ticket';

const props = defineProps<{ secret: string }>();
const now = useNow();

const ticket = shallowRef<MyTicket | null>(null);
const config = shallowRef<PublicConfig | null>(null);
const shop = shallowRef<PublicShop | null>(null);
const isOnline = ref(true);
const updatedAt = ref(Date.now());
const problem = ref('');
const isLeaving = ref(false);
let stop = () => {};
let isGone = false;
onScopeDispose(() => {
  isGone = true;
  stop();
});

const place = computed(() =>
  ticket.value && shop.value?.board
    ? findPlace(shop.value.board, ticket.value.number, now.value)
    : null,
);
const isActive = computed(
  () => place.value !== null && (place.value.isNow || place.value.ahead !== null),
);

async function loadTicket() {
  ticket.value = await api.ticket(props.secret);
}

onMounted(async () => {
  try {
    await loadTicket();
    config.value = await api.config();
  } catch (error) {
    problem.value =
      error instanceof ApiError && error.status === 404
        ? 'This token does not exist. Scan the QR code at the desk to get a new one.'
        : errorText(error);
    return;
  }
  if (isGone) return;
  stop = api.watchShop(ticket.value!.shopCode, {
    onData: (data) => {
      shop.value = data;
      updatedAt.value = Date.now();
      // The board lists only people who still wait. Ask what happened to this ticket.
      if (!isActive.value) void loadTicket().catch(() => {});
    },
    onConnection: (value) => {
      isOnline.value = value;
      if (value) updatedAt.value = Date.now();
    },
  });
});

// Helps when the page is open but the phone is in a pocket or another tab is in front.
watch(
  () => [place.value?.isNow, place.value?.ahead] as const,
  ([isNow, ahead], before) => {
    if (isNow) {
      document.title = "It's your turn";
      if (before[0] === false) navigator.vibrate?.([300, 100, 300]);
    } else if (typeof ahead === 'number') {
      document.title = ahead === 0 ? 'You are next' : `${ahead} before you`;
    }
  },
);

async function leave() {
  try {
    await api.leave(props.secret);
    await loadTicket();
  } catch (error) {
    problem.value = errorText(error);
  }
  isLeaving.value = false;
}

const ending = computed(() => {
  switch (ticket.value?.state) {
    case 'done':
      return { title: 'Your visit is finished', text: 'Thank you for waiting.' };
    case 'missed':
      return {
        title: 'You missed your turn',
        text: 'Go to the reception. They can put you next, and this page will change by itself.',
      };
    case 'left':
      return { title: 'You are not in the queue', text: 'You left, or the queue has closed.' };
    default:
      return null;
  }
});
</script>

<template>
  <div class="flex min-h-dvh flex-col" :class="{ 'bg-marigold text-tin': place?.isNow }">
    <ConnectionNote v-if="ticket" :is-online="isOnline" :updated-at="updatedAt" :now="now" />
    <main v-if="problem && !ticket" class="page max-w-lg py-16">
      <h1 class="text-4xl">No token here</h1>
      <p class="mt-4 text-lg text-soft">{{ problem }}</p>
    </main>
    <main v-else-if="!ticket || !shop" class="page max-w-lg py-16 text-soft">Loading...</main>

    <main v-else class="flex grow flex-col">
      <header class="page max-w-lg pt-8 pb-9">
        <h1 class="text-xl break-words">{{ shop.name }}</h1>
        <div class="mt-7 flex items-center gap-7">
          <TokenDisc :number="ticket.number" size="clamp(132px, 40vw, 172px)" />
          <p v-if="isActive && !place?.isNow">
            <span class="block text-lg text-soft">Now</span>
            <span class="numeral text-6xl">{{ shop.board?.now ?? '–' }}</span>
          </p>
        </div>
      </header>

      <section
        class="grow border-t-[10px]"
        :class="place?.isNow ? 'border-tin' : 'border-gloss-line bg-gloss text-white'"
      >
        <div class="page max-w-lg space-y-9 py-9">
          <div aria-live="polite">
            <TicketStatus
              v-if="isActive"
              :board="shop.board!"
              :number="ticket.number"
              :alert-ahead="ticket.alertAhead"
              :now="now"
            />
            <template v-else-if="ending">
              <h2 class="text-3xl">{{ ending.title }}</h2>
              <p class="mt-3 text-lg">{{ ending.text }}</p>
              <RouterLink
                v-if="ticket.state !== 'missed'"
                :to="`/q/${ticket.shopCode}`"
                class="btn btn-gold mt-6"
                @click="forgetTicket(ticket.shopCode)"
              >
                Get a new token
              </RouterLink>
            </template>
          </div>

          <template v-if="isActive && !place?.isNow">
            <AlertChoices v-if="config" :config="config" :secret="secret" :ticket="ticket" />
            <div>
              <div v-if="isLeaving" class="space-y-3">
                <p class="font-[650]">Give up your place? You cannot get it back.</p>
                <div class="flex flex-wrap gap-3">
                  <button type="button" class="btn btn-gold" @click="leave">Leave the queue</button>
                  <button type="button" class="btn" @click="isLeaving = false">Stay</button>
                </div>
              </div>
              <button v-else type="button" class="min-h-11 underline" @click="isLeaving = true">
                Leave the queue
              </button>
            </div>
          </template>
          <p v-if="problem" role="alert" class="font-[650]">{{ problem }}</p>
        </div>
      </section>
    </main>
  </div>
</template>
