<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';
import { api, errorText } from '@/lib/api';
import { me } from '@/lib/session';

const router = useRouter();
const email = ref('');
const code = ref('');
const isSent = ref(false);
const busy = ref(false);
const problem = ref('');
const codeField = useTemplateRef<HTMLInputElement>('codeField');

async function run(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  problem.value = '';
  try {
    await action();
  } catch (error) {
    problem.value = errorText(error);
  }
  busy.value = false;
}

const sendCode = () =>
  run(async () => {
    await api.sendCode(email.value);
    isSent.value = true;
    code.value = '';
    await nextTick();
    codeField.value?.focus();
  });

const verify = () =>
  run(async () => {
    me.value = await api.verify(email.value, code.value);
    await router.push(me.value.shop ? '/desk' : '/new-shop');
  });

function typeCode(event: Event) {
  // Pasting "123 456" from an email should work too.
  code.value = (event.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 6);
  (event.target as HTMLInputElement).value = code.value;
  if (code.value.length === 6) void verify();
}
</script>

<template>
  <main class="page max-w-lg py-12">
    <RouterLink to="/" class="text-2xl font-[800] [font-stretch:118%]">Baari</RouterLink>
    <h1 class="mt-12 text-4xl sm:text-5xl">{{ isSent ? 'Enter the code' : 'Sign in' }}</h1>

    <form v-if="!isSent" class="mt-6 space-y-5" @submit.prevent="sendCode">
      <p class="text-lg text-soft">
        We send a 6-digit code to your email. You do not need a password, and a new email creates a
        new account.
      </p>
      <div>
        <label for="email" class="mb-1.5 block font-[650]">Email</label>
        <input
          id="email"
          v-model.trim="email"
          class="field"
          type="email"
          autocomplete="email"
          required
          autofocus
        />
      </div>
      <button type="submit" class="btn btn-main" :disabled="busy">
        {{ busy ? 'Sending...' : 'Send code' }}
      </button>
    </form>

    <form v-else class="mt-6 space-y-5" @submit.prevent="verify">
      <p class="text-lg text-soft">
        We sent it to <strong class="text-ink">{{ email }}</strong>. It works for 10 minutes.
      </p>
      <div>
        <label for="code" class="mb-1.5 block font-[650]">6-digit code</label>
        <input
          id="code"
          ref="codeField"
          :value="code"
          class="field numeral max-w-60 text-3xl tracking-[0.15em]"
          inputmode="numeric"
          autocomplete="one-time-code"
          required
          @input="typeCode"
        />
      </div>
      <div class="flex flex-wrap gap-3">
        <button type="submit" class="btn btn-main" :disabled="busy || code.length < 6">
          Sign in
        </button>
        <button type="button" class="btn" :disabled="busy" @click="sendCode">
          Send a new code
        </button>
        <button type="button" class="btn" @click="isSent = false">Change email</button>
      </div>
    </form>
    <p role="alert" class="mt-5 min-h-6 font-[650] text-alarm">{{ problem }}</p>
  </main>
</template>
