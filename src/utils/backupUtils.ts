import type { PersonalEvent } from '../types/event';
import { normalizeRecurrence, normalizeTimeString, parseLocalDateParts } from './dateUtils';

export interface BackupPayload {
  app: 'mawaeidi';
  version: 1;
  exportedAt: string;
  events: PersonalEvent[];
}

export function serializeBackupPayload(
  events: PersonalEvent[],
  now: Date = new Date()
): string {
  const payload: BackupPayload = {
    app: 'mawaeidi',
    version: 1,
    exportedAt: now.toISOString(),
    events,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Validates and normalizes an imported JSON backup string into PersonalEvent[].
 * Accepts both the structured BackupPayload object and a plain PersonalEvent[] array.
 */
export function parseBackupPayload(rawText: string): PersonalEvent[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('ملف النسخة الاحتياطية غير صالح (صيغة JSON غير صحيحة).');
  }

  let candidateEvents: unknown;
  if (Array.isArray(parsed)) {
    candidateEvents = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    'events' in parsed &&
    Array.isArray((parsed as { events: unknown }).events)
  ) {
    candidateEvents = (parsed as { events: unknown[] }).events;
  } else {
    throw new Error('بنية ملف النسخة الاحتياطية غير متوافقة.');
  }

  const validEvents: PersonalEvent[] = [];
  const now = Date.now();

  for (const item of candidateEvents as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    const title = typeof rec.title === 'string' ? rec.title.trim() : '';
    const date = typeof rec.date === 'string' ? rec.date.trim() : '';

    if (!id || !title || !parseLocalDateParts(date)) {
      continue;
    }

    const time =
      typeof rec.time === 'string' ? normalizeTimeString(rec.time) : undefined;
    const notes =
      typeof rec.notes === 'string' && rec.notes.trim()
        ? rec.notes.trim()
        : undefined;
    const recurrence =
      typeof rec.recurrence === 'string'
        ? normalizeRecurrence(rec.recurrence as PersonalEvent['recurrence'])
        : 'none';
    const createdAt =
      typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
        ? rec.createdAt
        : now;
    const updatedAt =
      typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt)
        ? rec.updatedAt
        : createdAt;

    validEvents.push({
      id,
      title,
      date,
      time,
      notes,
      recurrence,
      createdAt,
      updatedAt,
    });
  }

  if ((candidateEvents as unknown[]).length > 0 && validEvents.length === 0) {
    throw new Error('لم يتم العثور على أحداث صالحة داخل الملف.');
  }

  return validEvents;
}

export interface FilePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: { description?: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle>;
}

export interface FileSystemHandlePermissionDescriptor {
  mode?: 'read' | 'readwrite';
}

export interface FileSystemFileHandleWithPermissions extends FileSystemFileHandle {
  queryPermission?: (
    descriptor?: FileSystemHandlePermissionDescriptor
  ) => Promise<PermissionState>;
  requestPermission?: (
    descriptor?: FileSystemHandlePermissionDescriptor
  ) => Promise<PermissionState>;
}

export function triggerFallbackJsonDownload(
  content: string,
  filename: string = 'mawaeidi-backup.json'
): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
