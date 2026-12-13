/**
 * Supabase REST RemoteSyncAdapter for FritechDataStore
 * ---------------------------------------------------------------------------
 * Zero-dependency adapter using Supabase PostgREST + smart foreground polling.
 * Automatically syncs catalog & Stepcraft edits across all team members.
 */
(function (global) {
  'use strict';

  if (!global.FritechDataStore || !global.FritechDataStore.RemoteSyncAdapter) {
    console.warn('SupabaseSyncAdapter: FritechDataStore not loaded yet.');
    return;
  }

  class SupabaseSyncAdapter extends global.FritechDataStore.RemoteSyncAdapter {
    constructor() {
      super();
      this.baseUrl = '';
      this.anonKey = '';
      this.table = 'fritech_store';
      this.pollIntervalMs = 20000;
    }

    async init(config) {
      const cfg = config || {};
      const url = (cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
      const anonKey = (cfg.supabaseAnonKey || '').trim();
      if (!url || !anonKey) {
        throw new Error('Missing supabaseUrl or supabaseAnonKey');
      }
      this.baseUrl = url;
      this.anonKey = anonKey;
      this.table = (cfg.table || 'fritech_store').trim();
      this.pollIntervalMs = Math.max(5000, Number(cfg.pollIntervalMs) || 20000);
    }

    _headers(extra) {
      return Object.assign(
        {
          apikey: this.anonKey,
          Authorization: 'Bearer ' + this.anonKey,
          'Content-Type': 'application/json'
        },
        extra || {}
      );
    }

    async pull(entityKey) {
      const endpoint =
        this.baseUrl +
        '/rest/v1/' +
        encodeURIComponent(this.table) +
        '?key=eq.' +
        encodeURIComponent(entityKey) +
        '&select=payload,updated_at,device_id';

      const res = await fetch(endpoint, {
        method: 'GET',
        headers: this._headers()
      });

      if (!res.ok) {
        throw new Error('Supabase pull failed (' + res.status + ')');
      }

      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        return undefined;
      }
      return rows[0].payload;
    }

    async push(entityKey, payload, meta) {
      const endpoint =
        this.baseUrl +
        '/rest/v1/' +
        encodeURIComponent(this.table) +
        '?on_conflict=key';

      const body = {
        key: entityKey,
        payload: payload === undefined ? null : payload,
        updated_at: (meta && meta.updatedAt) || new Date().toISOString(),
        device_id: (meta && meta.deviceId) || ''
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: this._headers({
          Prefer: 'resolution=merge-duplicates,return=minimal'
        }),
        body: JSON.stringify(body)
      });

      if (!res.ok) {
        throw new Error('Supabase push failed (' + res.status + ')');
      }
    }

    subscribe(onRemoteChange) {
      let timerId = null;
      let isChecking = false;
      let lastCheckAt = 0;

      const checkUpdates = async (force) => {
        if (isChecking || !navigator.onLine) return;
        if (!force && document.visibilityState !== 'visible') return;
        const now = Date.now();
        if (!force && now - lastCheckAt < 3000) return;

        isChecking = true;
        lastCheckAt = now;
        try {
          const endpoint =
            this.baseUrl +
            '/rest/v1/' +
            encodeURIComponent(this.table) +
            '?select=key,payload';
          const res = await fetch(endpoint, {
            method: 'GET',
            headers: this._headers()
          });
          if (!res.ok) return;
          const rows = await res.json();
          if (!Array.isArray(rows)) return;
          rows.forEach((row) => {
            if (row && row.key) {
              onRemoteChange(row.key, row.payload);
            }
          });
        } catch (_) {
          // Ignore transient network errors during background poll
        } finally {
          isChecking = false;
        }
      };

      const onFocus = () => checkUpdates(false);
      const onVisibility = () => {
        if (document.visibilityState === 'visible') checkUpdates(false);
      };

      timerId = global.setInterval(() => checkUpdates(false), this.pollIntervalMs);
      global.addEventListener('focus', onFocus);
      document.addEventListener('visibilitychange', onVisibility);

      return function unsubscribe() {
        if (timerId !== null) global.clearInterval(timerId);
        global.removeEventListener('focus', onFocus);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }
  }

  global.SupabaseSyncAdapter = SupabaseSyncAdapter;
})(window);
