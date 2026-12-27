import { onScopeDispose, ref, type Ref, shallowRef } from 'vue';
import type { Watcher } from './api';

/** Connects a page to live data for as long as the page is open. */
export function useLive<T>(watch: (watcher: Watcher<T>) => () => void) {
  const data = shallowRef<T | null>(null);
  const isOnline = ref(true);
  const updatedAt = ref(0);
  const stop = watch({
    onData: (value) => {
      data.value = value;
      updatedAt.value = Date.now();
    },
    onConnection: (value) => {
      isOnline.value = value;
      if (value) updatedAt.value = Date.now();
    },
  });
  onScopeDispose(stop);
  return { data, isOnline, updatedAt };
}

/** The current time, refreshed often enough for a waiting time in minutes. */
export function useNow(everyMs = 10_000): Ref<number> {
  const now = ref(Date.now());
  const timer = setInterval(() => (now.value = Date.now()), everyMs);
  onScopeDispose(() => clearInterval(timer));
  return now;
}
