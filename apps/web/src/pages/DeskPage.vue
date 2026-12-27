<script setup lang="ts">
import { describeWait, findPlace, nowServing, toBoard, waitingInOrder } from '@baari/queue';
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import ConnectionNote from '@/components/ConnectionNote.vue';
import StaffBar from '@/components/StaffBar.vue';
import TokenDisc from '@/components/TokenDisc.vue';
import { api, ApiError, errorText } from '@/lib/api';
import { useLive, useNow } from '@/lib/live';
import { me } from '@/lib/session';

const router = useRouter();
const now = useNow();
const { data: desk, isOnline, updatedAt } = useLive(api.watchDesk);

const busy = ref(false);
const message = ref('');
const name = ref('');
const note = ref('');
const isPausing = ref(false);
const isClosing = ref(false);

const queue = computed(() => desk.value?.queue ?? null);
const current = computed(() => (queue.value ? nowServing(queue.value) : null));
const waiting = computed(() => (queue.value ? waitingInOrder(queue.value) : []));
const board = computed(() => (queue.value ? toBoard(queue.value) : null));
const finished = computed(() =>
  (queue.value?.tickets ?? [])
    .filter((t) => t.state === 'done' || t.state === 'missed')
    .sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0)),
);
const served = computed(() => finished.value.filter((t) => t.state === 'done').length);
const isFromBefore = computed(
  () =>
    desk.value?.openedAt != null &&
    new Date(desk.value.openedAt).toDateString() !== new Date(now.value).toDateString(),
);

/** Runs one action at a time. The action may return a message to show. */
async function run(action: () => Promise<string | void>) {
  if (busy.value) return;
  busy.value = true;
  message.value = '';
  try {
    message.value = (await action()) ?? '';
  } catch (error) {
    message.value = errorText(error);
    if (error instanceof ApiError && error.status === 401) await askToSignIn();
  }
  busy.value = false;
}

async function askToSignIn() {
  me.value = null;
  await router.push('/sign-in');
}

// The live connection cannot say why it stopped. The session may have ended.
watch(isOnline, async (value) => {
  if (value) return;
  try {
    await api.me();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) await askToSignIn();
  }
});

const next = (outcome: 'done' | 'missed') =>
  run(() => api.next(current.value?.number ?? null, outcome));

const add = () =>
  run(async () => {
    const { number } = await api.addPerson(name.value);
    name.value = '';
    return `Token ${number}. Write it down for them.`;
  });

const bringBack = (number: number) =>
  run(async () => {
    await api.bringBack(number);
    return `${number} is next now.`;
  });

async function pause() {
  await run(() => api.pause(note.value));
  isPausing.value = false;
  note.value = '';
}

async function close() {
  isClosing.value = false;
  await run(async () => {
    await api.closeDay();
    return 'The queue is closed. All names were deleted.';
  });
}

const waitText = (number: number) => {
  const minutes = findPlace(board.value!, number, now.value).minutes;
  return minutes === null ? '' : describeWait(minutes);
};
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <ConnectionNote :is-online="isOnline" :updated-at="updatedAt" :now="now" />
    <StaffBar />

    <main v-if="!desk" class="page py-10 text-soft">Loading the queue...</main>

    <main v-else-if="!queue" class="page py-14">
      <h1 class="text-4xl sm:text-6xl">The queue is closed</h1>
      <p class="mt-4 max-w-xl text-lg text-soft">
        Open it when you are ready for visitors. Numbers start again at 1.
      </p>
      <button
        type="button"
        class="btn btn-main mt-8"
        :disabled="busy || !isOnline"
        @click="run(api.openDay)"
      >
        Open today's queue
      </button>
      <p role="status" class="mt-5">{{ message }}</p>
    </main>

    <main v-else class="flex grow flex-col">
      <section class="page pt-6 pb-10" aria-label="Now">
        <p v-if="isFromBefore" class="mb-6 rounded-md bg-marigold px-4 py-3 font-[650] text-tin">
          This queue was opened on an earlier day. Close it, then open a new one for today.
        </p>
        <div class="flex flex-wrap items-center gap-x-10 gap-y-6">
          <TokenDisc :number="current?.number ?? null" size="clamp(120px, 22vw, 190px)" />
          <div class="min-w-0 grow">
            <h1 class="text-3xl break-words sm:text-5xl">
              <template v-if="queue.status === 'paused'">On a break</template>
              <template v-else-if="current">{{ current.name }}</template>
              <template v-else>{{
                waiting.length ? 'Ready to call' : 'Nobody is waiting'
              }}</template>
            </h1>
            <p v-if="queue.status === 'paused'" class="mt-2 text-lg text-soft">
              {{ queue.note ?? 'Visitors see that the queue is on a break.' }}
            </p>
            <div class="mt-5 flex flex-wrap gap-3">
              <button
                v-if="queue.status === 'paused'"
                type="button"
                class="btn btn-main"
                :disabled="busy || !isOnline"
                @click="run(api.resume)"
              >
                Continue the queue
              </button>
              <template v-else>
                <button
                  type="button"
                  class="btn btn-main min-h-16 px-9 text-xl"
                  :disabled="busy || !isOnline || (!current && !waiting.length)"
                  @click="next('done')"
                >
                  {{ waiting.length ? `Call ${waiting[0]!.number}` : 'Finish visit' }}
                </button>
                <button
                  v-if="current"
                  type="button"
                  class="btn min-h-16"
                  :disabled="busy || !isOnline"
                  @click="next('missed')"
                >
                  {{ current.number }} did not come
                </button>
              </template>
            </div>
          </div>
        </div>
        <p role="status" class="mt-5 min-h-6 font-[650]">{{ message }}</p>
      </section>

      <div class="grow border-t-[10px] border-gloss-line bg-gloss text-white">
        <div class="page grid gap-x-14 gap-y-10 py-10 lg:grid-cols-[1.5fr_1fr]">
          <section>
            <h2 class="text-2xl">
              {{ waiting.length === 1 ? '1 person waiting' : `${waiting.length} people waiting` }}
            </h2>
            <ol v-if="waiting.length" aria-label="Waiting" class="mt-5 divide-y divide-white/20">
              <li
                v-for="ticket in waiting"
                :key="ticket.number"
                class="flex items-center gap-4 py-2.5"
              >
                <span class="numeral w-14 text-2xl text-marigold">{{ ticket.number }}</span>
                <span class="min-w-0 grow text-lg break-words">{{ ticket.name }}</span>
                <span class="text-right text-white/80">{{ waitText(ticket.number) }}</span>
              </li>
            </ol>
            <p v-else class="mt-4 text-white/85">
              Visitors join by scanning the QR code on your
              <RouterLink to="/poster" class="underline">poster</RouterLink>.
            </p>
          </section>

          <div class="space-y-10">
            <form @submit.prevent="add">
              <label for="add-name" class="block text-2xl font-[750] [font-stretch:112%]">
                Add someone without a phone
              </label>
              <div class="mt-4 flex gap-2">
                <input
                  id="add-name"
                  v-model.trim="name"
                  class="field"
                  required
                  maxlength="40"
                  placeholder="First name"
                />
                <button type="submit" class="btn btn-gold" :disabled="busy || !isOnline">
                  Add
                </button>
              </div>
            </form>

            <section v-if="finished.length">
              <h2 class="text-2xl">Called before</h2>
              <p class="mt-2 text-white/85">
                {{ served }} finished today. One visit takes about {{ board!.minutesEach }}
                {{ board!.minutesEach === 1 ? 'minute' : 'minutes' }}.
              </p>
              <ul class="mt-3 divide-y divide-white/20">
                <li
                  v-for="ticket in finished.slice(0, 5)"
                  :key="ticket.number"
                  class="flex items-center gap-4 py-2"
                >
                  <span class="numeral w-10 text-xl">{{ ticket.number }}</span>
                  <span class="min-w-0 grow break-words">
                    {{ ticket.name }}{{ ticket.state === 'missed' ? ', did not come' : '' }}
                  </span>
                  <button
                    type="button"
                    class="min-h-11 shrink-0 font-[650] underline"
                    :disabled="busy || !isOnline"
                    @click="bringBack(ticket.number)"
                  >
                    Put next
                  </button>
                </li>
              </ul>
            </section>

            <section class="space-y-4">
              <form v-if="isPausing" class="space-y-3" @submit.prevent="pause">
                <label for="note" class="block font-[650]">Message for visitors (optional)</label>
                <input
                  id="note"
                  v-model.trim="note"
                  class="field"
                  maxlength="100"
                  placeholder="Back at 2:30"
                />
                <div class="flex gap-3">
                  <button type="submit" class="btn btn-gold" :disabled="busy">Start break</button>
                  <button type="button" class="btn" @click="isPausing = false">Cancel</button>
                </div>
              </form>
              <div v-else-if="isClosing" class="space-y-3">
                <p class="font-[650]">
                  Close the queue?
                  {{ waiting.length ? `${waiting.length} people are still waiting.` : '' }}
                  All names will be deleted.
                </p>
                <div class="flex gap-3">
                  <button type="button" class="btn btn-gold" @click="close">Close the queue</button>
                  <button type="button" class="btn" @click="isClosing = false">Keep it open</button>
                </div>
              </div>
              <div v-else class="flex flex-wrap gap-3">
                <button
                  v-if="queue.status === 'open'"
                  type="button"
                  class="btn"
                  :disabled="!isOnline"
                  @click="isPausing = true"
                >
                  Take a break
                </button>
                <button type="button" class="btn" :disabled="!isOnline" @click="isClosing = true">
                  Close for today
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
