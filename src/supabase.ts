// Supabase client initialization and utilities

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Env } from './types';

export function getSupabaseClient(env: Env, authToken?: string): SupabaseClient {
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    },
  });

  return supabase;
}

export function getSupabaseServiceClient(env: Env): SupabaseClient {
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY;
  const supabase = createClient(env.SUPABASE_URL, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  return supabase;
}

export async function getUserFromToken(env: Env, authToken: string) {
  const supabase = getSupabaseClient(env, authToken);
  const { data: { user }, error } = await supabase.auth.getUser();
  
  if (error || !user) {
    return null;
  }
  
  return user;
}

