const DATABASE_NAME = 'clickerchess';
const DATABASE_VERSION = 1;
const STORE_NAME = 'game-data';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('Local browser storage is unavailable.'));
      return;
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Could not open game storage.'));
    request.onblocked = () => reject(new Error('Game storage is blocked by another tab.'));
  });
}

/** Atomically read and update a single versioned game-data value. */
export async function updateGameData<T, R>(
  key: string,
  update: (current: T | undefined) => { value: T; result: R },
): Promise<R> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let failure: unknown;
    let result: R;
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);
      request.onsuccess = () => {
        try {
          const next = update(request.result as T | undefined);
          result = next.result;
          store.put(next.value, key);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      request.onerror = () => { failure = new Error('Could not read game data.'); };
      transaction.oncomplete = () => { db.close(); resolve(result); };
      transaction.onabort = () => { db.close(); reject(failure ?? new Error('Could not save game data.')); };
      transaction.onerror = () => { /* onabort reports the failure */ };
    } catch (error) {
      db.close();
      reject(error);
    }
  });
}

export async function readGameData<T>(key: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let transaction: IDBTransaction;
    try {
      transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result as T | undefined);
      request.onerror = () => reject(new Error('Could not read game data.'));
      transaction.oncomplete = () => db.close();
      transaction.onabort = () => { db.close(); reject(new Error('Could not read game data.')); };
    } catch (error) {
      db.close();
      reject(error);
    }
  });
}

/** Read the former ranking database during one-time compatibility migration. */
export async function readLegacyRankingData(): Promise<unknown> {
  if (!globalThis.indexedDB) return undefined;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('clickerchess-ranking', 1);
    request.onupgradeneeded = () => {
      // Avoid creating the old database when it did not already exist.
      request.transaction?.abort();
      resolve(undefined);
    };
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('profile')) {
        db.close();
        resolve(undefined);
        return;
      }
      const transaction = db.transaction('profile', 'readonly');
      const get = transaction.objectStore('profile').get('ranking');
      get.onsuccess = () => resolve(get.result);
      get.onerror = () => reject(new Error('Could not read existing ranking data.'));
      transaction.oncomplete = () => db.close();
      transaction.onabort = () => { db.close(); reject(new Error('Could not read existing ranking data.')); };
    };
    request.onerror = () => resolve(undefined);
    request.onblocked = () => reject(new Error('Existing ranking storage is blocked by another tab.'));
  });
}
