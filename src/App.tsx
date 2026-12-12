import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, ChevronDown, Plus, Search, Settings, WifiOff, X } from 'lucide-react';
import { DeleteConfirmDialog } from './components/DeleteConfirmDialog';
import { EventCard } from './components/EventCard';
import { EventModal } from './components/EventModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsModal } from './components/SettingsModal';
import {
  type BackNavigationLayer,
  useMobileBackNavigation,
} from './hooks/useMobileBackNavigation';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useTheme } from './hooks/useTheme';
import {
  deleteStoredEvent,
  getAllStoredEvents,
  upsertStoredEvent,
} from './storage/eventDb';
import type { EventFormValues, PersonalEvent } from './types/event';
import {
  formatArabicHeaderDate,
  getLocalTodayString,
  msUntilNextLocalMidnight,
  normalizeRecurrence,
  normalizeTimeString,
  partitionEventsForDisplay,
} from './utils/dateUtils';
import { searchAllEvents } from './utils/searchUtils';

const INITIAL_VISIBLE_COUNT = 5;
const LOAD_MORE_STEP = 10;

function createEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [todayStr, setTodayStr] = useState<string>(() => getLocalTodayString());
  const [events, setEvents] = useState<PersonalEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingEvent, setEditingEvent] = useState<PersonalEvent | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [deletingEvent, setDeletingEvent] = useState<PersonalEvent | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isOnline = useOnlineStatus();
  const [isOfflineBannerDismissed, setIsOfflineBannerDismissed] = useState<boolean>(false);
  const [isIOSGuideOpen, setIsIOSGuideOpen] = useState<boolean>(false);

  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [todayVisibleCount, setTodayVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT);
  const [futureVisibleCount, setFutureVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT);
  const [pastVisibleCount, setPastVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT);

  useEffect(() => {
    if (isOnline) {
      setIsOfflineBannerDismissed(false);
    }
  }, [isOnline]);

  // Keep current local date synchronized automatically across midnight & app resume
  useEffect(() => {
    const syncToday = () => {
      const current = getLocalTodayString();
      setTodayStr((prev) => (prev === current ? prev : current));
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncToday();
      }
    };

    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', handleVisibility);

    let timeoutId = window.setTimeout(function tickMidnight() {
      syncToday();
      timeoutId = window.setTimeout(tickMidnight, msUntilNextLocalMidnight());
    }, msUntilNextLocalMidnight());

    return () => {
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearTimeout(timeoutId);
    };
  }, []);

  // Load persisted events from IndexedDB on initial mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await getAllStoredEvents();
        if (active) {
          setEvents(stored);
          setLoadError(null);
        }
      } catch (err) {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : 'تعذر تحميل الأحداث المحفوظة'
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const headerDate = useMemo(() => formatArabicHeaderDate(todayStr), [todayStr]);

  const { todayItems, futureItems, pastOnlyItems } = useMemo(
    () => partitionEventsForDisplay(events, todayStr),
    [events, todayStr]
  );

  const totalUpcomingCount = todayItems.length + futureItems.length;
  const hasAnyVisibleEvents = totalUpcomingCount > 0 || pastOnlyItems.length > 0;

  const isSearching = searchQuery.trim().length > 0;
  const searchResults = useMemo(() => {
    if (!isSearching) return [];
    return searchAllEvents(events, searchQuery, todayStr);
  }, [events, isSearching, searchQuery, todayStr]);

  const toggleSearch = useCallback(() => {
    setIsSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => searchInputRef.current?.focus(), 30);
      } else {
        setSearchQuery('');
      }
      return next;
    });
  }, []);

  const closeSearch = useCallback(() => {
    setIsSearchOpen(false);
    setSearchQuery('');
  }, []);

  const clearSearch = useCallback(() => {
    setSearchQuery('');
    searchInputRef.current?.focus();
  }, []);

  const openAddModal = useCallback(() => {
    setEditingEvent(null);
    setIsModalOpen(true);
  }, []);

  const openEditModal = useCallback((event: PersonalEvent) => {
    setEditingEvent(event);
    setIsModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    setEditingEvent(null);
  }, []);

  const closeSettings = useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  const closeDeleteDialog = useCallback(() => {
    setDeletingEvent(null);
  }, []);

  const closeIOSGuide = useCallback(() => {
    setIsIOSGuideOpen(false);
  }, []);

  const isHomeView =
    !isSearchOpen &&
    !isModalOpen &&
    !isSettingsOpen &&
    deletingEvent === null &&
    !isIOSGuideOpen;

  const backLayers = useMemo<BackNavigationLayer[]>(
    () => [
      { id: 'search', isOpen: isSearchOpen, onClose: closeSearch },
      { id: 'settings', isOpen: isSettingsOpen, onClose: closeSettings },
      { id: 'ios-guide', isOpen: isIOSGuideOpen, onClose: closeIOSGuide },
      { id: 'event-modal', isOpen: isModalOpen, onClose: closeModal },
      {
        id: 'delete-dialog',
        isOpen: deletingEvent !== null,
        onClose: closeDeleteDialog,
      },
    ],
    [
      closeDeleteDialog,
      closeIOSGuide,
      closeModal,
      closeSearch,
      closeSettings,
      deletingEvent,
      isIOSGuideOpen,
      isModalOpen,
      isSearchOpen,
      isSettingsOpen,
    ]
  );

  const { showExitHint } = useMobileBackNavigation(backLayers);

  const handleSaveEvent = useCallback(
    async (values: EventFormValues) => {
      setIsSaving(true);
      try {
        const now = Date.now();
        const normalizedTime = normalizeTimeString(values.time);
        const trimmedNotes = values.notes.trim();
        const recurrence = normalizeRecurrence(values.recurrence);

        const nextEvent: PersonalEvent = editingEvent
          ? {
              ...editingEvent,
              title: values.title.trim(),
              date: values.date,
              time: normalizedTime,
              notes: trimmedNotes || undefined,
              recurrence,
              updatedAt: now,
            }
          : {
              id: createEventId(),
              title: values.title.trim(),
              date: values.date,
              time: normalizedTime,
              notes: trimmedNotes || undefined,
              recurrence,
              createdAt: now,
              updatedAt: now,
            };

        await upsertStoredEvent(nextEvent);

        setEvents((prev) => {
          const exists = prev.some((item) => item.id === nextEvent.id);
          if (exists) {
            return prev.map((item) => (item.id === nextEvent.id ? nextEvent : item));
          }
          return [...prev, nextEvent];
        });

        setIsModalOpen(false);
        setEditingEvent(null);
      } finally {
        setIsSaving(false);
      }
    },
    [editingEvent]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deletingEvent) return;
    setIsDeleting(true);
    try {
      await deleteStoredEvent(deletingEvent.id);
      setEvents((prev) => prev.filter((item) => item.id !== deletingEvent.id));
      setDeletingEvent(null);
    } finally {
      setIsDeleting(false);
    }
  }, [deletingEvent]);

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <header
        data-testid="sticky-header"
        className="sticky top-0 z-30 border-b border-teal-500/25 bg-gradient-to-b from-white via-white to-teal-50/75 shadow-[0_8px_24px_-6px_rgba(13,148,136,0.22)] dark:border-teal-400/25 dark:from-[#131D33] dark:via-[#111B2E] dark:to-[#0F242D] dark:shadow-[0_10px_28px_-6px_rgba(20,184,166,0.28)]"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-1.5 sm:py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 shrink-0">
              <img
                src="/icon.svg"
                alt=""
                aria-hidden="true"
                width={32}
                height={32}
                className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg shadow-xs shrink-0"
              />
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
                مواعيدي
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openAddModal}
                className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition-transform duration-150 hover:bg-teal-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>إضافة حدث جديد</span>
              </button>
              {!isOnline && isOfflineBannerDismissed && isHomeView && (
                <button
                  type="button"
                  data-testid="header-offline-icon"
                  onClick={() => setIsOfflineBannerDismissed(false)}
                  aria-label="وضع عدم الاتصال بالإنترنت — اضغط لإظهار التنبيه"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-amber-600 hover:bg-amber-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 dark:text-amber-400 dark:hover:bg-amber-500/15"
                >
                  <WifiOff className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={toggleSearch}
                aria-label={isSearchOpen ? 'إغلاق البحث' : 'بحث في الأحداث'}
                aria-expanded={isSearchOpen}
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
                  isSearchOpen
                    ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                {isSearchOpen ? (
                  <X className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Search className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                aria-label="الإعدادات"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <Settings className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {isSearchOpen && (
            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute start-3 h-4 w-4 text-slate-400 dark:text-slate-500"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  id="global-search-input"
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setIsSearchOpen(false);
                      setSearchQuery('');
                    }
                  }}
                  placeholder="ابحث في جميع الأحداث، التواريخ، والملاحظات..."
                  aria-label="بحث في جميع الأحداث"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-9 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="مسح نص البحث"
                    className="absolute end-1 flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="mt-1.5 sm:mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 tabular-nums">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate min-w-0">
              {headerDate.weekday}، {headerDate.fullDate}
            </h1>

            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 shrink-0">
              <span>
                خلال ١٠ أيام:{' '}
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {totalUpcomingCount}
                </strong>
              </span>
              {pastOnlyItems.length > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span>
                    سابقة:{' '}
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      {pastOnlyItems.length}
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] bg-gradient-to-r from-transparent via-teal-500/65 to-transparent dark:via-teal-400/70"
        />
      </header>

      <main className="mx-auto max-w-4xl px-4 sm:px-6 pt-5 pb-36 sm:pt-7 sm:pb-28">
        <section
          aria-label="الأحداث القادمة خلال 10 أيام"
          className="space-y-7"
        >
          {isLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="جاري التحميل">
              <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
              <div className="h-24 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
            >
              {loadError}
            </div>
          ) : isSearching ? (
            <div className="space-y-3" data-testid="search-results-section">
              <div className="flex items-baseline justify-between px-1">
                <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200">
                  نتائج البحث
                </h2>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {searchResults.length}
                </span>
              </div>
              {searchResults.length === 0 ? (
                <div
                  data-testid="search-empty-state"
                  className="rounded-2xl border border-slate-200/90 bg-white px-6 py-10 text-center dark:border-slate-800 dark:bg-[#131C2E]"
                >
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    لا توجد نتائج مطابقة للبحث «{searchQuery.trim()}»
                  </p>
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    مسح البحث
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {searchResults.map((item) => (
                    <EventCard
                      key={`search_${item.event.id}`}
                      event={item.event}
                      displayDate={item.displayDate}
                      todayStr={todayStr}
                      onEdit={openEditModal}
                      onRequestDelete={setDeletingEvent}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : !hasAnyVisibleEvents ? (
            <div
              data-testid="empty-state"
              className="rounded-2xl border border-slate-200/90 bg-white px-6 py-12 sm:py-16 text-center dark:border-slate-800 dark:bg-[#131C2E]"
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-950/50 dark:text-teal-400">
                <CalendarPlus className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
                لا توجد أحداث قادمة خلال ١٠ أيام
              </h2>
              <p className="mt-1.5 mx-auto max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                سجّل مواعيدك ومناسباتك القادمة أو السابقة في ثوانٍ لتبقى أمامك دائمًا دون نسيان.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="mt-6 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition-transform duration-150 hover:bg-teal-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>إضافة أول حدث</span>
              </button>
            </div>
          ) : (
            <>
              {todayItems.length > 0 && (
                <div className="space-y-3" data-testid="today-section">
                  <div className="flex items-baseline justify-between px-1">
                    <h2 className="text-base font-semibold text-teal-800 dark:text-teal-300">
                      أحداث اليوم
                    </h2>
                    <span className="text-xs font-medium text-teal-700/80 dark:text-teal-400/80 tabular-nums">
                      {todayItems.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {todayItems.slice(0, todayVisibleCount).map((item) => (
                      <EventCard
                        key={`${item.event.id}_${item.displayDate}`}
                        event={item.event}
                        displayDate={item.displayDate}
                        todayStr={todayStr}
                        onEdit={openEditModal}
                        onRequestDelete={setDeletingEvent}
                      />
                    ))}
                  </div>
                  {todayItems.length > todayVisibleCount && (
                    <button
                      type="button"
                      data-testid="today-load-more"
                      onClick={() =>
                        setTodayVisibleCount((prev) => prev + LOAD_MORE_STEP)
                      }
                      className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-teal-200/80 bg-white px-4 py-2.5 text-sm font-medium text-teal-700 hover:bg-teal-50/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:border-teal-800/60 dark:bg-[#131C2E] dark:text-teal-300 dark:hover:bg-teal-950/30"
                    >
                      <span>المزيد</span>
                      <span className="text-xs opacity-75 tabular-nums">
                        ({todayItems.length - todayVisibleCount})
                      </span>
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              {futureItems.length > 0 && (
                <div className="space-y-3" data-testid="upcoming-section">
                  <div className="flex items-baseline justify-between px-1">
                    <h2 className="text-base font-semibold text-blue-800 dark:text-blue-300">
                      الأيام القادمة
                    </h2>
                    <span className="text-xs font-medium text-blue-700/80 dark:text-blue-400/80 tabular-nums">
                      {futureItems.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {futureItems.slice(0, futureVisibleCount).map((item) => (
                      <EventCard
                        key={`${item.event.id}_${item.displayDate}`}
                        event={item.event}
                        displayDate={item.displayDate}
                        todayStr={todayStr}
                        onEdit={openEditModal}
                        onRequestDelete={setDeletingEvent}
                      />
                    ))}
                  </div>
                  {futureItems.length > futureVisibleCount && (
                    <button
                      type="button"
                      data-testid="upcoming-load-more"
                      onClick={() =>
                        setFutureVisibleCount((prev) => prev + LOAD_MORE_STEP)
                      }
                      className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200/80 bg-white px-4 py-2.5 text-sm font-medium text-blue-700 hover:bg-blue-50/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-blue-800/60 dark:bg-[#131C2E] dark:text-blue-300 dark:hover:bg-blue-950/30"
                    >
                      <span>المزيد</span>
                      <span className="text-xs opacity-75 tabular-nums">
                        ({futureItems.length - futureVisibleCount})
                      </span>
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              {totalUpcomingCount === 0 && pastOnlyItems.length > 0 && (
                <div
                  data-testid="upcoming-empty-notice"
                  className="rounded-2xl border border-slate-200/90 bg-white px-5 py-6 text-center dark:border-slate-800 dark:bg-[#131C2E]"
                >
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    لا توجد أحداث قادمة خلال الأيام العشرة المقبلة
                  </p>
                </div>
              )}

              {pastOnlyItems.length > 0 && (
                <div className="space-y-3 pt-2" data-testid="past-section">
                  <div className="flex items-baseline justify-between px-1">
                    <h2 className="text-base font-semibold text-slate-600 dark:text-slate-300">
                      أحداث سابقة
                    </h2>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {pastOnlyItems.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {pastOnlyItems.slice(0, pastVisibleCount).map((item) => (
                      <EventCard
                        key={item.event.id}
                        event={item.event}
                        displayDate={item.displayDate}
                        todayStr={todayStr}
                        onEdit={openEditModal}
                        onRequestDelete={setDeletingEvent}
                      />
                    ))}
                  </div>
                  {pastOnlyItems.length > pastVisibleCount && (
                    <button
                      type="button"
                      data-testid="past-load-more"
                      onClick={() =>
                        setPastVisibleCount((prev) => prev + LOAD_MORE_STEP)
                      }
                      className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:border-slate-800 dark:bg-[#131C2E] dark:text-slate-200 dark:hover:bg-slate-800/70"
                    >
                      <span>المزيد</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        ({pastOnlyItems.length - pastVisibleCount})
                      </span>
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </main>

      {/* Mobile one-handed thumb action button (keeps sticky height <= 15% of mobile viewport) */}
      <div className="sm:hidden fixed bottom-3 inset-x-4 z-30 pointer-events-none">
        <button
          type="button"
          onClick={openAddModal}
          className="pointer-events-auto flex w-full h-11 items-center justify-center gap-2 rounded-2xl bg-teal-600 px-5 text-sm font-semibold text-white shadow-lg shadow-teal-900/20 transition-transform duration-150 hover:bg-teal-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          <span>إضافة حدث جديد</span>
        </button>
      </div>

      {/* Bottom-center coordinated floating stack: exit hint, dismissible offline banner, floating install card */}
      <div className="pointer-events-none fixed bottom-16 sm:bottom-5 inset-x-0 z-40 flex flex-col items-center gap-2.5 px-4">
        {showExitHint && (
          <div
            role="status"
            aria-live="polite"
            data-testid="exit-hint"
            className="rounded-xl bg-slate-900/95 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-slate-800/95 dark:text-slate-100 dark:border dark:border-slate-700/70"
          >
            اضغط مرة أخرى لإغلاق التطبيق
          </div>
        )}

        <OfflineIndicator
          isVisible={!isOnline && !isOfflineBannerDismissed}
          onDismiss={() => setIsOfflineBannerDismissed(true)}
        />

        <PWAInstallButton
          isIOSGuideOpen={isIOSGuideOpen}
          onOpenIOSGuide={() => setIsIOSGuideOpen(true)}
          onCloseIOSGuide={closeIOSGuide}
        />
      </div>

      <EventModal
        isOpen={isModalOpen}
        editingEvent={editingEvent}
        defaultDate={todayStr}
        isSaving={isSaving}
        onClose={closeModal}
        onSave={handleSaveEvent}
      />

      <DeleteConfirmDialog
        event={deletingEvent}
        isDeleting={isDeleting}
        onCancel={closeDeleteDialog}
        onConfirm={handleConfirmDelete}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        theme={theme}
        resolvedTheme={resolvedTheme}
        onSetTheme={setTheme}
        onEventsImported={setEvents}
        onClose={closeSettings}
      />
    </div>
  );
}
