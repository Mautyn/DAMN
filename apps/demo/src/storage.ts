const DATABASE = 'damn-demo';
const STORE = 'saves';

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** A single value in IndexedDB. */
export async function openStorage<T>() {
  const request = indexedDB.open(DATABASE, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  const database = await done(request);
  const store = (mode: IDBTransactionMode) => database.transaction(STORE, mode).objectStore(STORE);
  return {
    read: () => done<T | undefined>(store('readonly').get(0)),
    write: async (value: T) => void (await done(store('readwrite').put(value, 0))),
  };
}
