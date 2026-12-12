import { useCallback, useEffect, useState } from 'react';
import { ensureOfflineAssetsCached } from '../utils/offlineCacheManager';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isPreparingOffline, setIsPreparingOffline] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(userAgent) &&
      !(window as unknown as { MSStream?: unknown }).MSStream;
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Automatically inspect and fetch any missing core assets/icons/fonts on open and reconnect
    const syncMissing = () => {
      if (navigator.onLine) {
        ensureOfflineAssetsCached({ forceRefresh: false }).catch(() => {});
      }
    };

    syncMissing();
    window.addEventListener('online', syncMissing);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', syncMissing);
    };
  }, []);

  const prepareOfflineForInstall = useCallback(async () => {
    setIsPreparingOffline(true);
    try {
      return await ensureOfflineAssetsCached({
        forceRefresh: true,
        requestPersist: true,
      });
    } finally {
      setIsPreparingOffline(false);
    }
  }, []);

  const install = useCallback(async () => {
    // Start immediate full offline asset caching + persistent storage request
    const cachePromise = prepareOfflineForInstall();

    if (!deferredPrompt) {
      await cachePromise;
      return false;
    }

    // Invoke prompt immediately within the active user gesture
    await deferredPrompt.prompt();
    const [{ outcome }] = await Promise.all([
      deferredPrompt.userChoice,
      cachePromise,
    ]);

    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt, prepareOfflineForInstall]);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isPreparingOffline,
    prepareOfflineForInstall,
    install,
  };
}
