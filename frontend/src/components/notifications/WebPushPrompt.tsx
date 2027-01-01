'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import type { RootState } from '@/store';
import api from '@/lib/api';

type FirebaseCompat = {
  apps: unknown[];
  initializeApp: (config: Record<string, string>) => void;
  messaging: () => {
    getToken: (options: { vapidKey: string; serviceWorkerRegistration: ServiceWorkerRegistration }) => Promise<string>;
    onMessage: (callback: (payload: { notification?: { title?: string; body?: string } }) => void) => () => void;
  };
};

declare global {
  interface Window { firebase?: FirebaseCompat }
}

const firebaseConfig = {
  apiKey: 'AIzaSyDNNAV9qshrFXPQUdxkvsATkSMTf1u4P1I',
  authDomain: 'servdeal-production-a5083.firebaseapp.com',
  projectId: 'servdeal-production-a5083',
  storageBucket: 'servdeal-production-a5083.firebasestorage.app',
  messagingSenderId: '462485242766',
  appId: '1:462485242766:web:f8dc1f5ad56b3e857d9adf',
};

const loadFirebaseCompat = async () => {
  const scripts = [
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js',
  ];
  for (const src of scripts) {
    if (document.querySelector(`script[src="${src}"]`)) continue;
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Firebase SDK load failed'));
      document.head.appendChild(script);
    });
  }
  if (!window.firebase) throw new Error('Firebase SDK unavailable');
  if (!window.firebase.apps.length) window.firebase.initializeApp(firebaseConfig);
  return window.firebase;
};

export function WebPushPrompt() {
  const user = useSelector((state: RootState) => state.auth.user);
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const autoRegistrationRef = useRef<string | null>(null);

  useEffect(() => {
    setDismissed(localStorage.getItem('servdeal-notification-prompt-dismissed') === 'true');
    setSupported(typeof window !== 'undefined' && 'Notification' in window
      && 'serviceWorker' in navigator && 'PushManager' in window);
    setEnabled(false);
  }, []);

  // If the user granted browser permission earlier, silently restore the FCM
  // token registration after login/page reload instead of asking them to opt in again.
  useEffect(() => {
    if (!user?.id || !['customer', 'provider', 'worker'].includes(user.role)
      || !supported || Notification.permission !== 'granted'
      || autoRegistrationRef.current === user.id) return;

    autoRegistrationRef.current = user.id;
    let cancelled = false;
    (async () => {
      try {
        const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
        if (!vapidKey) throw new Error('Missing Firebase VAPID configuration');
        const firebase = await loadFirebaseCompat();
        const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
        const token = await firebase.messaging().getToken({ vapidKey, serviceWorkerRegistration: registration });
        if (!token) throw new Error('Firebase did not return a browser token');
        if (cancelled) return;
        await api.post('/notifications/device-token', { token });
        if (!cancelled) setEnabled(true);
      } catch (error) {
        autoRegistrationRef.current = null;
        console.error('[WebPush] Existing permission registration failed:', error);
      }
    })();

    return () => { cancelled = true; };
  }, [user?.id, user?.role, supported]);

  const enablePush = async () => {
    if (!user?.id || !['customer', 'provider', 'worker'].includes(user.role) || busy) return;
    const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
    if (!vapidKey) {
      toast.error('Push notification configuration is incomplete. Please contact support.');
      return;
    }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast.error('Notification permission was not granted.');
        return;
      }
      const firebase = await loadFirebaseCompat();
      const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      const token = await firebase.messaging().getToken({ vapidKey, serviceWorkerRegistration: registration });
      if (!token) throw new Error('Firebase did not return a browser token');
      await api.post('/notifications/device-token', { token });
      setEnabled(true);
      toast.success('ServDeal push notifications enabled on this browser.');
    } catch (error) {
      console.error('[WebPush] Registration failed:', error);
      toast.error('Could not enable notifications. Please retry after checking browser permissions.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!user?.id || !['customer', 'provider', 'worker'].includes(user.role) || !supported || !enabled || !window.firebase) return;
    const unsubscribe = window.firebase.messaging().onMessage((payload) => {
      const title = payload.notification?.title || 'ServDeal';
      const body = payload.notification?.body || 'You have a new update.';
      toast.success(`${title}: ${body}`, { duration: 6000 });
    });
    return unsubscribe;
  }, [user?.id, user?.role, supported, enabled]);

  if (!user?.id || !['customer', 'provider', 'worker'].includes(user.role) || !supported || enabled || dismissed) return null;

  const dismissPrompt = () => {
    setDismissed(true);
    localStorage.setItem('servdeal-notification-prompt-dismissed', 'true');
  };

  return (
    <aside
      aria-label="ServDeal notification settings"
      className="fixed bottom-3 left-3 right-3 z-[100] mx-auto w-auto max-w-[340px] overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-[0_12px_40px_rgba(11,31,77,0.18)] dark:border-slate-700 dark:bg-slate-900 sm:bottom-5 sm:left-auto sm:right-5"
    >
      <div className="flex items-start gap-3 p-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#ff7a00] dark:bg-orange-950/50">
          <Bell className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 pr-1">
          <p className="text-sm font-bold leading-5 text-[#0b1f4d] dark:text-white">Stay in the loop</p>
          <p className="mt-1 text-xs leading-4 text-slate-600 dark:text-slate-300">
            Get booking and service updates from ServDeal.
          </p>
        </div>
        <button
          type="button"
          onClick={dismissPrompt}
          aria-label="Close notification prompt"
          className="-mr-1 -mt-1 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
        <button
          type="button"
          onClick={dismissPrompt}
          className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Not now
        </button>
        <button
          type="button"
          onClick={enablePush}
          disabled={busy}
          className="rounded-lg bg-[#ff7a00] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? 'Enabling…' : 'Enable alerts'}
        </button>
      </div>
    </aside>
  );
}
