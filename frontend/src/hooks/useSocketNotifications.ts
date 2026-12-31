'use client';

import { useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { getServDealSoundEvent, playServDealSound } from '@/lib/notificationSound';

const getSocketUrl = () => {
  if (typeof window === 'undefined') return '';
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (apiUrl) return apiUrl.replace('/api/v1', '');
  const host = window.location.host;
  if (host.endsWith('.onrender.com')) {
    const name = host.replace('.onrender.com', '');
    return `https://${name}-backend.onrender.com`;
  }
  return 'http://localhost:5000';
};

export function useSocketNotifications() {
  const { user } = useSelector((s: RootState) => s.auth);

  useEffect(() => {
    if (!user?.id || !['customer', 'provider', 'worker', 'employer', 'employee', 'admin', 'superadmin'].includes(user.role || '')) return;

    const socketUrl = getSocketUrl();
    if (!socketUrl) return;

    const socket: Socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });

    socket.emit('join:user', user.id);

    socket.on('booking:new', (booking: { bookingId?: string }) => {
      if (user.role !== 'provider') return;
      playServDealSound('booking_accepted');
      toast.success(`New booking request received${booking.bookingId ? ` · #${booking.bookingId}` : ''}`, { duration: 6000 });
    });

    socket.on('notification', ({ title, message, type }: { title: string; message: string; type?: string }) => {
      const soundEvent = getServDealSoundEvent(`${type || ''} ${title} ${message}`);
      playServDealSound(soundEvent);
      if (type === 'badge') toast.success(`🏅 ${title}: ${message}`, { duration: 6000 });
      else if (type === 'job_alert') toast.success(`🔔 ${title}: ${message}`, { duration: 5000 });
      else if (type === 'team') toast.success(`👥 ${title}: ${message}`, { duration: 5000 });
      else if (type === 'training') toast.success(`📚 ${title}: ${message}`, { duration: 5000 });
      else if (type === 'tool') toast.success(`🔧 ${title}: ${message}`, { duration: 5000 });
      else if (type === 'referral') toast.success(`💰 ${title}: ${message}`, { duration: 5000 });
      else if (type === 'matching') toast.success(`🤖 ${title}: ${message}`, { duration: 5000 });
      else toast.success(`${title}: ${message}`, { duration: 5000 });
    });

    socket.on('booking:update', (booking: { bookingId: string; status: string }) => {
      playServDealSound(getServDealSoundEvent(booking.status));
      toast.success(`Booking ${booking.bookingId} is now ${booking.status.replaceAll('_', ' ')}`, { duration: 5000 });
    });


    const handleBookingEvent = (eventName: string, label: string) => (booking: { bookingId?: string; status?: string }) => {
      const soundEvent = getServDealSoundEvent(eventName);
      playServDealSound(soundEvent);
      toast.success(`Booking ${booking.bookingId || ''} ${label}`.trim(), { duration: 5000 });
    };
    socket.on('booking:accepted', handleBookingEvent('booking_accepted', 'accepted'));
    socket.on('booking:started', handleBookingEvent('on_the_way', 'provider is on the way'));
    socket.on('booking:arrived', handleBookingEvent('arrived', 'provider has arrived'));
    socket.on('booking:completed', handleBookingEvent('completed', 'service completed'));

    return () => {
      socket.disconnect();
    };
  }, [user?.id, user?.role]);
}
