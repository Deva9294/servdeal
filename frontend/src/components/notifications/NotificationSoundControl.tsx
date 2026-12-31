'use client';

import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { playServDealSound } from '@/lib/notificationSound';

export function NotificationSoundControl() {
  const [enabled, setEnabled] = useState(true);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  useEffect(() => {
    setEnabled(window.localStorage.getItem('servdeal-sounds') !== 'off');
  }, []);
  const toggle = () => {
    if (!enabled) {
      setEnabled(true);
      window.localStorage.setItem('servdeal-sounds', 'on');
      setAudioUnlocked(true);
      playServDealSound('default');
      return;
    }
    if (!audioUnlocked) {
      // The first deliberate tap unlocks browser audio without unexpectedly muting alerts.
      setAudioUnlocked(true);
      playServDealSound('default');
      return;
    }
    setEnabled(false);
    window.localStorage.setItem('servdeal-sounds', 'off');
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={enabled ? 'Turn notification sounds off' : 'Turn notification sounds on'}
      title={enabled ? (audioUnlocked ? 'Notification sounds on · Tap to mute' : 'Tap to enable and test notification sound') : 'Notification sounds off · Tap to enable and test'}
      className="fixed bottom-5 right-5 z-[80] flex h-11 w-11 items-center justify-center rounded-full border border-white/60 bg-white/90 text-brand-navy shadow-lg backdrop-blur-xl transition hover:-translate-y-0.5 hover:shadow-xl print:hidden"
    >
      {enabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
    </button>
  );
}
