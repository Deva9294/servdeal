'use client';

export type ServDealSoundEvent = 'payment_success' | 'booking_accepted' | 'on_the_way' | 'arrived' | 'completed' | 'worker_job' | 'default';

const patterns: Record<ServDealSoundEvent, number[]> = {
  payment_success: [660, 880, 1100],
  booking_accepted: [740, 980],
  on_the_way: [520, 740],
  arrived: [880, 660, 880],
  completed: [660, 880, 1320],
  worker_job: [620, 820],
  default: [660, 760],
};

let audioContext: AudioContext | null = null;
let lastPlayedAt = 0;

export function playServDealSound(event: ServDealSoundEvent = 'default') {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem('servdeal-sounds') === 'off') return;
    const now = Date.now();
    if (now - lastPlayedAt < 650) return;
    lastPlayedAt = now;
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    audioContext ||= new AudioContextClass();
    if (audioContext.state === 'suspended') void audioContext.resume();
    const ctx = audioContext;
    patterns[event].forEach((frequency, index) => {
      const start = ctx.currentTime + index * 0.14;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.2);
    });
  } catch {
    // Audio is optional; notification delivery must never fail because sound is unavailable.
  }
}

export function getServDealSoundEvent(value: string): ServDealSoundEvent {
  const status = value.toLowerCase().replaceAll('-', '_').replaceAll(' ', '_');
  if (/payment.*(success|paid)|paid.*payment/.test(status)) return 'payment_success';
  if (/accept/.test(status)) return 'booking_accepted';
  if (/on_the_way|on_the_way|en_route|travelling/.test(status)) return 'on_the_way';
  if (/arriv/.test(status)) return 'arrived';
  if (/complete|finished|done/.test(status)) return 'completed';
  if (/worker|job_alert|new_job|job/.test(status)) return 'worker_job';
  return 'default';
}
