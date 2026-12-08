import { cloudApi } from './cloud';
import { demoApi } from './demo';
import type { Api } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Cloud when Supabase keys are configured, otherwise a browser-only demo. */
export const api: Api = url && key ? cloudApi(url, key) : demoApi();
