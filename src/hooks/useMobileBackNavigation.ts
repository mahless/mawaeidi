import { useEffect, useRef, useState } from 'react';

export interface BackNavigationLayer {
  id: string;
  isOpen: boolean;
  onClose: () => void;
}

interface HistoryMarkerState {
  __mawaeidi?: 'exit-anchor' | 'home-guard' | 'overlay';
  depth?: number;
  [key: string]: unknown;
}

const EXIT_CONFIRM_TIMEOUT_MS = 2200;

export function useMobileBackNavigation(layers: BackNavigationLayer[]) {
  const [showExitHint, setShowExitHint] = useState(false);

  const layersRef = useRef(layers);
  layersRef.current = layers;

  const pushedDepthRef = useRef(0);
  const ignorePopCountRef = useRef(0);
  const hasGuardEntryRef = useRef(false);
  const exitArmedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);

  const openCount = layers.reduce((count, layer) => count + (layer.isOpen ? 1 : 0), 0);

  // Initialize base exit-anchor + home-guard entries and listen to popstate (hardware/browser Back)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const currentState = (window.history.state ?? {}) as HistoryMarkerState;
    if (currentState.__mawaeidi === 'home-guard') {
      hasGuardEntryRef.current = true;
    } else if (currentState.__mawaeidi === 'overlay') {
      window.history.replaceState(
        { ...currentState, __mawaeidi: 'home-guard' },
        ''
      );
      hasGuardEntryRef.current = true;
    } else {
      window.history.replaceState(
        { ...currentState, __mawaeidi: 'exit-anchor' },
        ''
      );
      window.history.pushState({ __mawaeidi: 'home-guard' }, '');
      hasGuardEntryRef.current = true;
    }

    const clearExitArm = () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      exitArmedRef.current = false;
      setShowExitHint(false);
    };

    const handlePopState = () => {
      if (ignorePopCountRef.current > 0) {
        ignorePopCountRef.current -= 1;
        return;
      }

      // If an overlay/search layer is open, close only the topmost open layer
      const activeLayers = layersRef.current.filter((layer) => layer.isOpen);
      if (activeLayers.length > 0) {
        clearExitArm();
        if (pushedDepthRef.current > 0) {
          pushedDepthRef.current -= 1;
        }
        const topmost = activeLayers[activeLayers.length - 1];
        topmost.onClose();
        return;
      }

      // We are on the clean Home screen and the user pressed Back
      hasGuardEntryRef.current = false;

      if (!exitArmedRef.current) {
        exitArmedRef.current = true;
        setShowExitHint(true);

        if (exitTimerRef.current !== null) {
          window.clearTimeout(exitTimerRef.current);
        }

        // If no second Back press happens within the window, re-arm the home guard
        exitTimerRef.current = window.setTimeout(() => {
          exitTimerRef.current = null;
          exitArmedRef.current = false;
          setShowExitHint(false);

          const stillHome = layersRef.current.every((layer) => !layer.isOpen);
          if (stillHome && !hasGuardEntryRef.current) {
            window.history.pushState({ __mawaeidi: 'home-guard' }, '');
            hasGuardEntryRef.current = true;
          }
        }, EXIT_CONFIRM_TIMEOUT_MS);
      } else {
        clearExitArm();
        try {
          window.close();
        } catch {
          // Non-standalone browser tabs ignore window.close(); native history exit handles navigation
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  // Synchronize history stack depth when overlays open or close via UI controls
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (openCount > pushedDepthRef.current) {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      exitArmedRef.current = false;
      setShowExitHint(false);

      if (!hasGuardEntryRef.current) {
        window.history.pushState({ __mawaeidi: 'home-guard' }, '');
        hasGuardEntryRef.current = true;
      }

      while (pushedDepthRef.current < openCount) {
        pushedDepthRef.current += 1;
        window.history.pushState(
          { __mawaeidi: 'overlay', depth: pushedDepthRef.current },
          ''
        );
      }
    } else if (openCount < pushedDepthRef.current) {
      const diff = pushedDepthRef.current - openCount;
      pushedDepthRef.current = openCount;
      ignorePopCountRef.current += diff;
      window.history.go(-diff);
    }
  }, [openCount]);

  return { showExitHint };
}
