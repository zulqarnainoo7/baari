<script setup lang="ts">
import { callNext, nowServing, toBoard } from '@baari/queue';
import { computed, ref } from 'vue';
import TicketStatus from '@/components/TicketStatus.vue';
import TokenDisc from '@/components/TokenDisc.vue';
import TokenLine from '@/components/TokenLine.vue';
import { IS_DEMO } from '@/lib/api';
import { useNow } from '@/lib/live';
import { sampleQueue } from '@/lib/sample-queue';

const MINE = 12;
const TOKENS_SHOWN = 14;

const now = useNow();
const queue = ref(sampleQueue(Date.now()));
const board = computed(() => toBoard(queue.value));
const current = computed(() => nowServing(queue.value));
const line = computed(() =>
  [board.value.now, ...board.value.waiting].filter((n) => n !== null).slice(0, TOKENS_SHOWN),
);
const isMineDone = computed(() => (current.value?.number ?? Infinity) > MINE);

function next() {
  queue.value = isMineDone.value
    ? sampleQueue(Date.now())
    : callNext(queue.value, current.value?.number ?? null, 'done', Date.now());
}
</script>

<template>
  <div class="min-h-dvh overflow-x-clip">
    <header class="page flex items-center justify-between py-5">
      <span class="text-2xl font-[800] [font-stretch:118%]">Baari</span>
      <RouterLink v-if="!IS_DEMO" to="/desk" class="btn">Sign in</RouterLink>
    </header>

    <main>
      <section class="page pt-4 sm:pt-8">
        <h1 class="max-w-4xl text-[clamp(2.6rem,7.2vw,5.4rem)]">
          Wait at home. Come when it's your turn.
        </h1>
        <p class="mt-5 max-w-xl text-lg text-soft">
          Baari puts the token number on each visitor's own phone. When the receptionist calls the
          next person, every phone moves.
        </p>
        <RouterLink to="/desk" class="btn btn-main mt-6">
          {{ IS_DEMO ? 'Open the demo desk' : 'Start a queue' }}
        </RouterLink>
      </section>

      <TokenLine :numbers="line" :mine="MINE" />

      <section class="border-t-[10px] border-gloss-line bg-gloss text-white" aria-label="Try it">
        <div class="page grid items-start gap-10 py-12 md:grid-cols-[1fr_20rem] md:gap-20">
          <div>
            <h2 class="text-3xl sm:text-4xl">Press the button. Watch Sara's phone.</h2>
            <p class="mt-3 max-w-md text-white/85">
              You are the receptionist. Sara has token {{ MINE }} and is still at home.
            </p>
            <div class="mt-8 flex flex-wrap items-center gap-6">
              <TokenDisc :number="board.now" size="104px" />
              <div>
                <p class="mb-3 text-lg">{{ current?.name }} is with the doctor</p>
                <button type="button" class="btn btn-gold" @click="next">
                  {{ isMineDone ? 'Start again' : 'Next patient' }}
                </button>
              </div>
            </div>
          </div>

          <div
            class="mx-auto w-full max-w-80 rounded-[2.2rem] border-[9px] border-tin bg-wall p-6 pb-9 text-ink"
            aria-live="polite"
            aria-label="Sara's phone"
            role="group"
          >
            <p class="text-soft">Dr. Ahmed Clinic</p>
            <div class="my-6 flex items-center gap-4">
              <TokenDisc :number="MINE" size="92px" />
              <p>
                <span class="block text-soft">Now</span>
                <span class="numeral text-4xl">{{ board.now }}</span>
              </p>
            </div>
            <div class="min-h-36">
              <p v-if="isMineDone" class="text-3xl font-[750]">Visit finished</p>
              <TicketStatus v-else :board="board" :number="MINE" :alert-ahead="3" :now="now" />
            </div>
          </div>
        </div>
      </section>

      <section class="page py-16">
        <h2 class="text-3xl sm:text-4xl">How a day works</h2>
        <ol class="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-3">
          <li>
            <h3 class="text-xl">1. Open the queue</h3>
            <p class="mt-2 text-soft">
              Print the QR code once and put it at the door. Each morning, press one button.
            </p>
          </li>
          <li>
            <h3 class="text-xl">2. Visitors scan it</h3>
            <p class="mt-2 text-soft">
              They type a first name and get a number. There is no app to install and no account.
              People without a phone get a number from the desk.
            </p>
          </li>
          <li>
            <h3 class="text-xl">3. Call the next person</h3>
            <p class="mt-2 text-soft">
              Phones and the waiting room screen update together. Visitors who are away get an alert
              when their turn is close.
            </p>
          </li>
        </ol>
        <p class="mt-12 max-w-2xl border-t border-rule pt-6 text-soft">
          Baari keeps a first name and a number, and an email only if the visitor asks for an alert.
          Names, emails and alert addresses are deleted when the queue closes. It never asks why
          someone came.
        </p>
      </section>
    </main>

    <footer class="page border-t border-rule py-6 text-soft">
      Baari means "turn" in Urdu. Free and
      <a class="underline" href="https://github.com/zulqarnainoo7/baari">open source</a>, by
      <a class="underline" href="https://zulqarnain-dev.netlify.app">Muhammad ZulqarNain</a>.
    </footer>
  </div>
</template>
