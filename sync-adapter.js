/**
 * Fritech Data & Sync Backbone (v2)
 * ---------------------------------------------------------------------------
 * Abstracts all catalog and Stepcraft persistence behind FritechDataStore so
 * the app runs 100% offline with localStorage today, while making it trivial
 * to plug in a real-time cloud backend (e.g., Supabase or Firebase Firestore)
 * in the future via FritechDataStore.setRemoteAdapter(adapter, config).
 */
(function (global) {
  'use strict';

  const KEYS = {
    catalog: 'fritech_custom_catalog_v1',
    stepcraft: 'fritech_custom_stepcraft_v1',
    syncQueue: 'fritech_sync_queue_v1',
    deviceId: 'fritech_device_id_v1',
    syncMeta: 'fritech_sync_meta_v1'
  };

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function getDeviceId() {
    let id = localStorage.getItem(KEYS.deviceId);
    if (!id) {
      id = 'dev_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
      localStorage.setItem(KEYS.deviceId, id);
    }
    return id;
  }

  function readMeta() {
    return safeParse(localStorage.getItem(KEYS.syncMeta), { lastSyncedAt: null });
  }

  function writeMeta(meta) {
    localStorage.setItem(KEYS.syncMeta, JSON.stringify(meta));
  }

  // Offline mutation queue for future two-way cloud sync
  const OfflineSyncQueue = {
    getAll() {
      return safeParse(localStorage.getItem(KEYS.syncQueue), []);
    },
    enqueue(entityKey, action, payload) {
      const queue = this.getAll();
      queue.push({
        id: 'mut_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        entityKey,
        action,
        payload,
        updatedAt: new Date().toISOString(),
        deviceId: getDeviceId()
      });
      localStorage.setItem(KEYS.syncQueue, JSON.stringify(queue));
      return queue.length;
    },
    clear() {
      localStorage.removeItem(KEYS.syncQueue);
    },
    count() {
      return this.getAll().length;
    }
  };

  /**
   * Template interface for a future Cloud Sync Adapter (Supabase / Firebase).
   * Pass an instance implementing these methods to FritechDataStore.setRemoteAdapter().
   */
  class RemoteSyncAdapter {
    async init(_config) {
      throw new Error('RemoteSyncAdapter.init() must be implemented');
    }
    async pull(_entityKey) {
      throw new Error('RemoteSyncAdapter.pull() must be implemented');
    }
    async push(_entityKey, _payload, _meta) {
      throw new Error('RemoteSyncAdapter.push() must be implemented');
    }
    subscribe(_onRemoteChange) {
      return function unsubscribe() {};
    }
  }

  const listeners = new Set();
  let remoteAdapter = null;
  let remoteUnsubscribe = null;
  let currentState = navigator.onLine ? 'idle' : 'offline';

  function applyRemotePayload(entityKey, remotePayload) {
    if (remotePayload === undefined) return false;
    const prevRaw = localStorage.getItem(entityKey);
    if (remotePayload === null) {
      if (prevRaw === null) return false;
      localStorage.removeItem(entityKey);
      return true;
    }
    const nextRaw = JSON.stringify(remotePayload);
    if (prevRaw === nextRaw) return false;
    localStorage.setItem(entityKey, nextRaw);
    return true;
  }

  function emitDataUpdated(keys) {
    if (!keys || keys.length === 0) return;
    try {
      global.dispatchEvent(new CustomEvent('fritech:data-updated', { detail: { keys } }));
    } catch (_) {}
  }

  function notify() {
    const status = FritechDataStore.getStatus();
    listeners.forEach((fn) => {
      try { fn(status); } catch (_) {}
    });
  }

  function recordMutation(entityKey, action, payload) {
    if (remoteAdapter) {
      OfflineSyncQueue.enqueue(entityKey, action, payload);
      if (navigator.onLine) {
        FritechDataStore.syncNow().catch(() => {});
      } else {
        currentState = 'offline';
        notify();
      }
    } else {
      notify();
    }
  }

  const FritechDataStore = {
    KEYS,
    RemoteSyncAdapter,

    getDeviceId,

    getStatus() {
      const meta = readMeta();
      return {
        mode: remoteAdapter ? 'cloud' : 'local',
        state: remoteAdapter ? (navigator.onLine ? currentState : 'offline') : 'local',
        pendingCount: OfflineSyncQueue.count(),
        lastSyncedAt: meta.lastSyncedAt || null,
        deviceId: getDeviceId()
      };
    },

    subscribe(listener) {
      listeners.add(listener);
      try { listener(this.getStatus()); } catch (_) {}
      return () => listeners.delete(listener);
    },

    // --- Catalog Delta (CNC / CO2 / Fiber) ---
    loadCatalogDelta() {
      return safeParse(localStorage.getItem(KEYS.catalog), null);
    },
    saveCatalogDelta(delta) {
      localStorage.setItem(KEYS.catalog, JSON.stringify(delta));
      recordMutation(KEYS.catalog, 'upsert', delta);
    },
    clearCatalogDelta() {
      localStorage.removeItem(KEYS.catalog);
      recordMutation(KEYS.catalog, 'clear', null);
    },
    hasCatalogDelta() {
      return !!localStorage.getItem(KEYS.catalog);
    },

    // --- Stepcraft Configurator Data ---
    loadStepcraftData() {
      return safeParse(localStorage.getItem(KEYS.stepcraft), null);
    },
    saveStepcraftData(data) {
      localStorage.setItem(KEYS.stepcraft, JSON.stringify(data));
      recordMutation(KEYS.stepcraft, 'upsert', data);
    },
    clearStepcraftData() {
      localStorage.removeItem(KEYS.stepcraft);
      recordMutation(KEYS.stepcraft, 'clear', null);
    },
    hasStepcraftData() {
      return !!localStorage.getItem(KEYS.stepcraft);
    },

    // --- Future Cloud Sync Hook ---
    async setRemoteAdapter(adapter, config) {
      if (remoteUnsubscribe) {
        remoteUnsubscribe();
        remoteUnsubscribe = null;
      }
      remoteAdapter = adapter;
      if (!adapter) {
        currentState = 'local';
        notify();
        return;
      }
      currentState = 'syncing';
      notify();
      await adapter.init(config || {});
      if (typeof adapter.subscribe === 'function') {
        remoteUnsubscribe = adapter.subscribe((entityKey, remotePayload) => {
          if (entityKey === KEYS.catalog || entityKey === KEYS.stepcraft) {
            const changed = applyRemotePayload(entityKey, remotePayload);
            writeMeta({ lastSyncedAt: new Date().toISOString() });
            notify();
            if (changed) emitDataUpdated([entityKey]);
          }
        });
      }
      await this.syncNow();
    },

    async syncNow() {
      if (!remoteAdapter) return this.getStatus();
      if (!navigator.onLine) {
        currentState = 'offline';
        notify();
        return this.getStatus();
      }
      currentState = 'syncing';
      notify();
      const changedKeys = [];
      try {
        const pending = OfflineSyncQueue.getAll();
        for (const item of pending) {
          await remoteAdapter.push(item.entityKey, item.payload, {
            action: item.action,
            updatedAt: item.updatedAt,
            deviceId: item.deviceId
          });
        }
        OfflineSyncQueue.clear();

        const remoteCatalog = await remoteAdapter.pull(KEYS.catalog);
        if (applyRemotePayload(KEYS.catalog, remoteCatalog)) {
          changedKeys.push(KEYS.catalog);
        }

        const remoteStepcraft = await remoteAdapter.pull(KEYS.stepcraft);
        if (applyRemotePayload(KEYS.stepcraft, remoteStepcraft)) {
          changedKeys.push(KEYS.stepcraft);
        }

        writeMeta({ lastSyncedAt: new Date().toISOString() });
        currentState = 'idle';
      } catch (err) {
        console.error('FritechDataStore sync failed:', err);
        currentState = 'error';
      }
      notify();
      emitDataUpdated(changedKeys);
      return this.getStatus();
    }
  };

  global.addEventListener('online', () => {
    if (remoteAdapter) FritechDataStore.syncNow().catch(() => {});
    else notify();
  });
  global.addEventListener('offline', () => {
    if (remoteAdapter) currentState = 'offline';
    notify();
  });

  global.FritechDataStore = FritechDataStore;
})(window);
