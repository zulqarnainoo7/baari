<script setup lang="ts">
import type { MyTicket, PublicConfig } from '@baari/queue';
import { ref } from 'vue';
import { api, errorText } from '@/lib/api';
import { pushSupport, subscribe } from '@/lib/push';

const props = defineProps<{ config: PublicConfig; secret: string; ticket: MyTicket }>();

const support = ref(pushSupport());
const hasPush = ref(props.ticket.hasPush);
const hasEmail = ref(props.ticket.hasEmail);
const email = ref('');
const busy = ref(false);
const problem = ref('');

async function run(action: () => Promise<void>) {
  busy.value = true;
  problem.value = '';
  try {
    await action();
  } catch (error) {
    problem.value = errorText(error);
  }
  busy.value = false;
}

const turnOnPush = () =>
  run(async () => {
    const subscription = await subscribe(props.config.pushKey!);
    support.value = pushSupport();
    if (!subscription) return;
    await api.savePush(props.secret, subscription);
    hasPush.value = true;
  });

const saveEmail = () =>
  run(async () => {
    await api.saveEmail(props.secret, email.value);
    hasEmail.value = true;
  });
</script>

<template>
  <section class="space-y-4">
    <h2 class="text-2xl">Tell me when it's close</h2>

    <template v-if="config.pushKey">
      <p v-if="hasPush">This phone will get an alert, even if you close the page.</p>
      <button
        v-else-if="support === 'ready'"
        type="button"
        class="btn btn-gold"
        :disabled="busy"
        @click="turnOnPush"
      >
        Send alerts to this phone
      </button>
      <p v-else-if="support === 'blocked'">
        Alerts are blocked. Allow notifications for this page in your browser settings.
      </p>
      <p v-else-if="support === 'needs-install'">
        On an iPhone, first add this page to your home screen: press Share, then "Add to Home
        Screen". Open it from there to turn on alerts.
      </p>
    </template>

    <template v-if="config.canEmail">
      <p v-if="hasEmail">You will also get an email.</p>
      <form v-else class="space-y-2" @submit.prevent="saveEmail">
        <label for="alert-email" class="block font-[650]">Or get an email</label>
        <div class="flex gap-2">
          <input
            id="alert-email"
            v-model.trim="email"
            class="field"
            type="email"
            required
            autocomplete="email"
          />
          <button type="submit" class="btn" :disabled="busy">Save</button>
        </div>
      </form>
    </template>

    <p v-if="!hasPush && !hasEmail" class="text-white/85">
      Without an alert, keep this page open. It updates by itself.
    </p>
    <p v-if="problem" role="alert" class="font-[650]">{{ problem }}</p>
  </section>
</template>
