/**
 * Fritech Cloud Sync Configuration (Supabase)
 * ---------------------------------------------------------------------------
 * Fill in your Supabase Project URL and anon public key below, then commit
 * this file to GitHub so every team member automatically syncs via the cloud.
 *
 * One-time Supabase SQL setup (run in Supabase Dashboard -> SQL Editor):
 *
 *   create table if not exists public.fritech_store (
 *     key text primary key,
 *     payload jsonb,
 *     updated_at timestamptz not null default now(),
 *     device_id text
 *   );
 *   alter table public.fritech_store enable row level security;
 *   create policy "Team read/write access"
 *     on public.fritech_store
 *     for all
 *     using (true)
 *     with check (true);
 */
(function (global) {
  'use strict';

  global.FRITECH_CLOUD_CONFIG = {
    supabaseUrl: 'https://cknjigznahcugkvfdwcs.supabase.co',
    supabaseAnonKey: 'sb_publishable_mOP8Ygoj5ZjKyohPUucK_g_WM9qfD2d',
    table: 'fritech_store',
    pollIntervalMs: 20000
  };
})(window);
