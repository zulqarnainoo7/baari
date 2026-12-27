<script setup lang="ts">
import { onMounted, ref } from 'vue';
import ShopForm from '@/components/ShopForm.vue';
import StaffBar from '@/components/StaffBar.vue';
import { api, errorText, type ShopInput } from '@/lib/api';
import { me } from '@/lib/session';

const staff = ref<string[]>([]);
const email = ref('');
const busy = ref(false);
const message = ref('');

async function run(action: () => Promise<unknown>, done: string) {
  busy.value = true;
  message.value = '';
  try {
    await action();
    message.value = done;
  } catch (error) {
    message.value = errorText(error);
  }
  busy.value = false;
}

const loadStaff = async () => (staff.value = await api.staff());
onMounted(() => run(loadStaff, ''));

const save = (shop: ShopInput) =>
  run(async () => (me.value = await api.updateShop(shop)), 'Changes saved.');

const add = () =>
  run(async () => {
    await api.addStaff(email.value);
    email.value = '';
    await loadStaff();
  }, 'Added. They can sign in with this email.');

const remove = (person: string) =>
  run(async () => {
    await api.removeStaff(person);
    await loadStaff();
  }, `${person} can no longer open the desk.`);
</script>

<template>
  <StaffBar />
  <main class="page py-8 pb-20">
    <h1 class="text-4xl sm:text-5xl">Settings</h1>
    <p role="status" class="mt-4 min-h-6 font-[650]">{{ message }}</p>
    <div class="mt-4 grid gap-x-20 gap-y-12 md:grid-cols-2">
      <section>
        <h2 class="mb-5 text-2xl">Your shop</h2>
        <ShopForm :start="me!.shop!" action="Save changes" :busy="busy" @save="save" />
      </section>
      <section>
        <h2 class="text-2xl">Staff</h2>
        <p class="mt-2 text-soft">
          Staff can run the desk. They sign in with a code sent to their own email.
        </p>
        <ul class="mt-4 divide-y divide-rule">
          <li v-for="person in staff" :key="person" class="flex items-center gap-4 py-2">
            <span class="min-w-0 grow break-all">{{ person }}</span>
            <button
              type="button"
              class="min-h-11 font-[650] underline"
              :disabled="busy"
              @click="remove(person)"
            >
              Remove
            </button>
          </li>
        </ul>
        <form class="mt-5" @submit.prevent="add">
          <label for="staff-email" class="mb-1.5 block font-[650]">Email</label>
          <div class="flex gap-2">
            <input id="staff-email" v-model.trim="email" class="field" type="email" required />
            <button type="submit" class="btn" :disabled="busy">Add</button>
          </div>
        </form>
      </section>
    </div>
  </main>
</template>
