<script setup lang="ts">
import QRCode from 'qrcode';
import { onMounted, ref } from 'vue';
import StaffBar from '@/components/StaffBar.vue';
import { me } from '@/lib/session';

const shop = me.value!.shop!;
const link = new URL(`${import.meta.env.BASE_URL}q/${shop.code}`, location.href).href;
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const picture = ref('');
const print = () => window.print();

onMounted(async () => {
  picture.value = await QRCode.toDataURL(link, {
    width: 900,
    margin: 1,
    color: { dark: '#10261f' },
  });
});
</script>

<template>
  <StaffBar />
  <div class="page pt-4 pb-6 print:hidden">
    <button type="button" class="btn btn-main" @click="print">Print the poster</button>
    <p v-if="isLocal" class="mt-4 max-w-2xl">
      This address works only on this computer. Phones can open it after you put Baari online.
    </p>
  </div>
  <main class="mx-auto max-w-2xl bg-white px-10 pt-12 text-tin print:max-w-none">
    <h1 class="text-5xl break-words">{{ shop.name }}</h1>
    <p class="mt-5 text-2xl">
      Scan this with your phone to get your token. You do not need an app.
    </p>
    <img
      v-if="picture"
      :src="picture"
      alt="QR code that opens the queue"
      class="mx-auto my-8 w-96"
    />
    <div class="-mx-10 border-t-[10px] border-gloss-line bg-gloss px-10 py-7 text-white">
      <p class="text-xl">Without the camera, open:</p>
      <p class="mt-1 text-xl font-[650] break-all">{{ link }}</p>
    </div>
  </main>
</template>
