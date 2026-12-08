import type { PersonalEvent } from '../types/event';

const DB_NAME = 'mawaeidi_db';
const DB_VERSION = 2;
const EVENTS_STORE = 'events';
const SETTINGS_STORE = 'settings';
const BACKUP_CONFIG_KEY = 'linked_backup';

export interface LinkedBackupConfig {
  fileHandle: FileSystemFileHandle;
  fileName: string;
  lastUpdatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB غير مدعوم في هذا المتصفح'));
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(EVENTS_STORE)) {
        const store = db.createObjectStore(EVENTS_STORE, { keyPath: 'id' });
        store.createIndex('by_date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE);
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('تعذر فتح قاعدة البيانات المحلية'));
    };
  });

  return dbPromise;
}

export async function getAllStoredEvents(): Promise<PersonalEvent[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVENTS_STORE, 'readonly');
    const store = tx.objectStore(EVENTS_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      resolve(Array.isArray(request.result) ? (request.result as PersonalEvent[]) : []);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('تعذر قراءة الأحداث المحفوظة'));
    };
  });
}

export async function upsertStoredEvent(event: PersonalEvent): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVENTS_STORE, 'readwrite');
    const store = tx.objectStore(EVENTS_STORE);
    store.put(event);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر حفظ الحدث محليًا'));
    tx.onabort = () => reject(tx.error ?? new Error('تم إلغاء عملية الحفظ'));
  });
}

export async function importStoredEvents(events: PersonalEvent[]): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVENTS_STORE, 'readwrite');
    const store = tx.objectStore(EVENTS_STORE);
    for (const event of events) {
      store.put(event);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر استيراد الأحداث'));
    tx.onabort = () => reject(tx.error ?? new Error('تم إلغاء عملية الاستيراد'));
  });
}

export async function deleteStoredEvent(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EVENTS_STORE, 'readwrite');
    const store = tx.objectStore(EVENTS_STORE);
    store.delete(id);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر حذف الحدث'));
    tx.onabort = () => reject(tx.error ?? new Error('تم إلغاء عملية الحذف'));
  });
}

export async function getLinkedBackupConfig(): Promise<LinkedBackupConfig | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readonly');
    const store = tx.objectStore(SETTINGS_STORE);
    const request = store.get(BACKUP_CONFIG_KEY);

    request.onsuccess = () => {
      resolve((request.result as LinkedBackupConfig | undefined) ?? null);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('تعذر قراءة إعدادات النسخة الاحتياطية'));
    };
  });
}

export async function saveLinkedBackupConfig(
  config: LinkedBackupConfig
): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    const store = tx.objectStore(SETTINGS_STORE);
    store.put(config, BACKUP_CONFIG_KEY);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر حفظ ربط الملف'));
  });
}

export async function clearLinkedBackupConfig(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    const store = tx.objectStore(SETTINGS_STORE);
    store.delete(BACKUP_CONFIG_KEY);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر إلغاء ربط الملف'));
  });
}
