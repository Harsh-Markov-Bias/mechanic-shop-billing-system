import { cloudApi } from './cloud';
import { demoApi } from './demo';
import type { Api } from './types';

// Tolerate common copy-paste slips: spaces/new lines, a trailing slash, or the /rest/v1 suffix.
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

/** Cloud when Supabase keys are configured, otherwise a browser-only demo. */
export const api: Api = url && key ? cloudApi(url, key) : demoApi();
