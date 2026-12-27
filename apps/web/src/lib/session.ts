import type { Me } from '@baari/queue';
import { shallowRef } from 'vue';
import { api, ApiError } from './api';

export const me = shallowRef<Me | null>(null);

/** Asks the server who is signed in. Returns null when nobody is. */
export async function loadMe(): Promise<Me | null> {
  if (me.value) return me.value;
  try {
    me.value = await api.me();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
  }
  return me.value;
}
