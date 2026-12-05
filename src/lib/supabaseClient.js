import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const normalizedUrl = typeof url === 'string' ? url.trim() : '';
const normalizedPublishableKey = typeof publishableKey === 'string' ? publishableKey.trim() : '';

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function hasPublishableKeyShape(value) {
  return value.startsWith('sb_publishable_') || (value.startsWith('eyJ') && value.split('.').length === 3);
}

const validUrl = isValidHttpUrl(normalizedUrl);
const validPublishableKey = hasPublishableKeyShape(normalizedPublishableKey);
export const supabaseConfigured = validUrl && validPublishableKey;
export const supabase = supabaseConfigured
  ? createClient(normalizedUrl, normalizedPublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

export function getSupabaseConfigError() {
  if (!normalizedUrl) return 'VITE_SUPABASE_URL';
  if (!validUrl) return 'VITE_SUPABASE_URL غير صالح';
  if (!normalizedPublishableKey) return 'VITE_SUPABASE_PUBLISHABLE_KEY';
  if (!validPublishableKey) return 'VITE_SUPABASE_PUBLISHABLE_KEY غير صالح';
  return null;
}
