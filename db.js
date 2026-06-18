/**
 * IndexedDB Local Data Store Manager
 * Handles persistent offline caching for user settings, logs console history, and Snapshot captures.
 */

export const ObservatoryDB = (() => {
  const DB_NAME = 'CosmicObservatoryDB';
  const DB_VERSION = 1;
  let dbPromise = null;

  function initDB() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        
        // 1. Store settings as key-value pairs
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
        // 2. Store console output logs with auto-increment keys
        if (!db.objectStoreNames.contains('logs')) {
          db.createObjectStore('logs', { keyPath: 'id', autoIncrement: true });
        }
        // 3. Store captured snapshots and metadata
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots', { keyPath: 'id', autoIncrement: true });
        }
      };

      request.onsuccess = (e) => {
        resolve(e.target.result);
      };

      request.onerror = (e) => {
        reject(e.target.error);
      };
    });

    return dbPromise;
  }

  /**
   * Saves a setting value to local settings store.
   */
  async function saveSetting(key, val) {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('settings', 'readwrite');
      const store = tx.objectStore('settings');
      const req = store.put(val, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Retrieves a setting value.
   */
  async function getSetting(key) {
    const db = await initDB();
    return new Promise((resolve) => {
      const tx = db.transaction('settings', 'readonly');
      const store = tx.objectStore('settings');
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  }

  /**
   * Saves a console log row.
   */
  async function addLog(logText, type = 'info') {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('logs', 'readwrite');
      const store = tx.objectStore('logs');
      const req = store.add({
        timestamp: Date.now(),
        text: logText,
        type: type
      });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Retrieves log history up to a limit.
   */
  async function getLogs(limit = 50) {
    const db = await initDB();
    return new Promise((resolve) => {
      const tx = db.transaction('logs', 'readonly');
      const store = tx.objectStore('logs');
      const req = store.getAll();
      req.onsuccess = () => {
        const sorted = req.result.sort((a, b) => a.timestamp - b.timestamp);
        resolve(sorted.slice(-limit));
      };
      req.onerror = () => resolve([]);
    });
  }

  /**
   * Clears old history to save storage.
   */
  async function clearLogs() {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('logs', 'readwrite');
      const store = tx.objectStore('logs');
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Saves a canvas snapshot image (blob) with metadata.
   */
  async function addSnapshot(imageBlob, metadata) {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const store = tx.objectStore('snapshots');
      const req = store.add({
        timestamp: Date.now(),
        image: imageBlob,
        metadata: metadata
      });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Retrieves all snapshots, newest first.
   */
  async function getSnapshots() {
    const db = await initDB();
    return new Promise((resolve) => {
      const tx = db.transaction('snapshots', 'readonly');
      const store = tx.objectStore('snapshots');
      const req = store.getAll();
      req.onsuccess = () => {
        resolve(req.result.sort((a, b) => b.timestamp - a.timestamp));
      };
      req.onerror = () => resolve([]);
    });
  }

  /**
   * Deletes a snapshot.
   */
  async function deleteSnapshot(id) {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const store = tx.objectStore('snapshots');
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  return {
    saveSetting,
    getSetting,
    addLog,
    getLogs,
    clearLogs,
    addSnapshot,
    getSnapshots,
    deleteSnapshot
  };
})();
