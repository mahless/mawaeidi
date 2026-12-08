export type RecurrenceType = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface PersonalEvent {
  id: string;
  title: string;
  date: string; // Local calendar anchor/start date YYYY-MM-DD (past, today, or future)
  time?: string; // Optional local time HH:MM (24h)
  notes?: string;
  recurrence?: RecurrenceType; // Defaults to 'none' when omitted
  createdAt: number;
  updatedAt: number;
}

export interface EventFormValues {
  title: string;
  date: string;
  time: string;
  notes: string;
  recurrence: RecurrenceType;
}

export interface DisplayEventItem {
  event: PersonalEvent;
  displayDate: string; // The date shown on this card (occurrence date for recurring, or event.date)
  isRecurringOccurrence: boolean;
}
