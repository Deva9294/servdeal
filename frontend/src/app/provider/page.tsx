'use client';

import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/lib/utils';
import { Calendar, CheckCircle, Clock, Wallet, ChevronRight, MapPin, Car, Award } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import toast from 'react-hot-toast';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ServiceIcon } from '@/components/services/ServiceIcon';

export default function ProviderDashboard() {
  const qc = useQueryClient();
  const [locLoading, setLocLoading] = useState(false);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const { data: providerProfile } = useQuery({
    queryKey: ['provider-profile'],
    queryFn: async () => {
      const res = await api.get('/providers/me');
      return res.data.data;
    },
  });

  const { data: bookings, isLoading } = useQuery({
    queryKey: ['provider-bookings'],
    queryFn: async () => {
      const res = await api.get('/bookings/provider');
      return res.data.data;
    },
  });

  const hasActiveJourney = (bookings || []).some((booking: { status: string }) => booking.status === 'on_the_way');

  const { data: wallet } = useQuery({
    queryKey: ['wallet'],
    queryFn: async () => {
      const res = await api.get('/payments/wallet');
      return res.data.data;
    },
  });

  const { data: settlements = [] } = useQuery({
    queryKey: ['provider-settlements'],
    queryFn: async () => {
      const res = await api.get('/providers/me/settlements');
      return res.data.data || [];
    },
  });

  const toggleAvailability = async () => {
    setAvailabilityLoading(true);
    try {
      const res = await api.patch('/providers/online');
      toast.success(res.data?.data?.isOnline ? 'You are now online and visible to nearby customers' : 'You are now offline');
      qc.invalidateQueries({ queryKey: ['provider-profile'] });
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || (err instanceof Error ? err.message : 'Could not update availability'));
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const updateLocation = () => {
    setLocLoading(true);
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported');
      setLocLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        api.patch('/providers/location', {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }).then(() => {
          toast.success('Live location updated');
          qc.invalidateQueries({ queryKey: ['provider-profile'] });
        }).catch(() => {
          toast.error('Failed to update location');
        }).finally(() => setLocLoading(false));
      },
      () => {
        toast.error('Could not get location');
        setLocLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const totalBookings = bookings?.length || 0;
  const completed = bookings?.filter((b: { status: string }) => b.status === 'completed').length || 0;
  const pending = bookings?.filter((b: { status: string }) => b.status === 'pending' || b.status === 'upcoming').length || 0;
  const walletBalance = wallet?.balance || 0;
  const paidPayouts = settlements.filter((row: { status: string }) => row.status === 'paid')
    .reduce((sum: number, row: { providerPayable?: number }) => sum + (row.providerPayable || 0), 0);
  const pendingPayouts = settlements.filter((row: { status: string }) => ['pending_approval', 'approved'].includes(row.status))
    .reduce((sum: number, row: { providerPayable?: number }) => sum + (row.providerPayable || 0), 0);
  const upcomingBookings = (bookings || []).filter((b: { status: string }) => b.status === 'upcoming' || b.status === 'pending');

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0b1f4d] via-[#102b60] to-[#1b427d] p-6 text-white shadow-xl shadow-blue-950/10 sm:p-8">
        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center"><div><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-orange-200">Professional workspace</p><h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Welcome to your business hub</h2><p className="mt-2 max-w-xl text-sm text-white/65">Manage your availability, respond to bookings and keep your service profile up to date.</p></div><Link href="/provider/services" className="inline-flex w-fit items-center rounded-full bg-brand-orange px-5 py-3 text-xs font-bold text-white hover:bg-orange-600">Manage services →</Link></div>
      </section>
      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Bookings', value: String(totalBookings), sub: 'All time', trend: null, icon: Calendar, color: 'bg-blue-50 text-blue-600' },
          { label: 'Completed Bookings', value: String(completed), sub: 'All time', trend: null, icon: CheckCircle, color: 'bg-green-50 text-green-600' },
          { label: 'Pending Bookings', value: String(pending), sub: 'Today', trend: null, icon: Clock, color: 'bg-orange-50 text-orange-600' },
          { label: 'Wallet Balance', value: formatCurrency(walletBalance), sub: 'Available', trend: null, icon: Wallet, color: 'bg-purple-50 text-purple-600' },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-500">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold text-brand-navy">{stat.value}</p>
                <p className="mt-1 text-xs text-slate-500">{stat.sub}</p>
              </div>
              <div className={`rounded-full p-3 ${stat.color}`}>
                <stat.icon className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Permanent shop pin and private journey GPS */}
      <Card className="flex items-center gap-4 bg-brand-navy p-5 text-white">
        <div className="rounded-full bg-brand-orange p-3">
          <Car className="h-6 w-6 text-white" />
        </div>
        <div className="flex-1">
          <p className="font-semibold">Registered Shop Location</p>
          {providerProfile?.currentLocation?.coordinates ? (
            <p className="text-sm text-white/70">
              Lat: {providerProfile.currentLocation.coordinates[1].toFixed(5)}, Lng: {providerProfile.currentLocation.coordinates[0].toFixed(5)}
            </p>
          ) : (
            <p className="text-sm text-white/70">Shop GPS pin is not set.</p>
          )}
          <p className="mt-1 text-xs text-white/70">
            {providerProfile?.shopLocationVerificationStatus === 'verified'
              ? 'Admin verified permanent pin — it does not move.'
              : 'Shop GPS is waiting for admin approval.'}
          </p>
          <p className="mt-1 text-xs text-white/70">
            {hasActiveJourney && providerProfile?.isOnline
              ? 'Live GPS sharing is active for your accepted journey.'
              : hasActiveJourney
                ? 'Your journey is active. Go Online to resume live GPS sharing.'
                : 'Live GPS is shared only while travelling to an accepted booking.'}
          </p>
        </div>
        {hasActiveJourney && providerProfile?.isOnline && (
          <Button variant="outline" size="sm" className="border-white/30 text-white hover:bg-white/20" onClick={updateLocation} disabled={locLoading}>
            <MapPin className="h-4 w-4 mr-1" />
            {locLoading ? 'Updating...' : 'Refresh GPS'}
          </Button>
        )}
      </Card>

      <Card className="flex flex-wrap items-center gap-4 p-5">
        <div className="flex-1">
          <p className="font-semibold text-brand-navy">Booking Availability</p>
          <p className="text-sm text-slate-500">Current status: {providerProfile?.isOnline ? 'Online — customers can find you' : 'Offline — hidden from new customer searches'}</p>
        </div>
        <Button onClick={toggleAvailability} disabled={availabilityLoading || !providerProfile || providerProfile.verificationStatus !== 'verified' || providerProfile.shopLocationVerificationStatus !== 'verified' || !providerProfile.shopLocationVerifiedAt || (providerProfile.isOnline && hasActiveJourney)}>
          {availabilityLoading ? 'Updating...' : providerProfile?.isOnline ? 'Go Offline' : 'Go Online'}
        </Button>
        {providerProfile?.verificationStatus !== 'verified' && <p className="w-full text-xs text-amber-700">Online mode unlocks after admin verifies your provider profile.</p>}
        {providerProfile?.verificationStatus === 'verified' && providerProfile?.shopLocationVerificationStatus !== 'verified' && <p className="w-full text-xs text-amber-700">Your permanent shop GPS pin must be approved by admin before going online.</p>}
        {providerProfile?.isOnline && hasActiveJourney && <p className="w-full text-xs text-amber-700">Finish your active journey before switching Offline.</p>}
        {!providerProfile?.isOnline && hasActiveJourney && <p className="w-full text-xs text-amber-700">Your active journey is in progress. Go Online to resume customer GPS tracking.</p>}
      </Card>

      {/* Earnings + Upcoming Bookings */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div><h3 className="font-semibold text-brand-navy">Payout Overview</h3><p className="mt-1 text-xs text-slate-500">Verified settlement ledger</p></div>
            <Link href="/provider/earnings" className="text-xs font-bold text-brand-orange">View details →</Link>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t pt-4 text-sm">
            <div><p className="text-xs text-slate-500">Payouts recorded as paid</p><p className="font-bold text-green-600">{formatCurrency(paidPayouts)}</p></div>
            <div><p className="text-xs text-slate-500">Pending approval / payout</p><p className="font-bold text-brand-navy">{formatCurrency(pendingPayouts)}</p></div>
          </div>
          <p className="mt-3 text-xs text-slate-500">Wallet balance ({formatCurrency(walletBalance)}) is shown separately and is not treated as a provider payout.</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-brand-navy">Upcoming Bookings</h3>
            <Link href="/provider/bookings" className="text-sm text-brand-orange">View All</Link>
          </div>
          <div className="mt-4 space-y-3">
            {isLoading ? (
              <Skeleton className="h-16" />
            ) : (
              upcomingBookings.slice(0, 5).map((b: { _id: string; service: { name: string }; customer: { name: string }; address: { city: string }; status: string; scheduledAt: string }, i: number) => (
                <Link key={b._id || i} href="/provider/bookings">
                  <div className="flex items-center gap-3 rounded-xl border p-3 hover:bg-slate-50 transition cursor-pointer">
                    <div className="text-center min-w-[50px]">
                      <p className="text-xs font-bold text-brand-orange">{new Date(b.scheduledAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-sm">{b.service?.name}</p>
                      <p className="text-xs text-slate-500">{b.customer?.name} · {b.address?.city}</p>
                    </div>
                    <Badge status={b.status} className="text-xs">{b.status}</Badge>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </div>
                </Link>
              ))
            )}
            {!isLoading && !upcomingBookings.length && (
              <p className="text-sm text-slate-500">No upcoming bookings.</p>
            )}
          </div>
        </Card>
      </div>

      {/* Service Performance + My Services */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-brand-navy">Service Performance</h3>
          <div className="mt-4 flex items-center gap-6">
            <div><p className="text-3xl font-bold text-brand-navy">{Number(providerProfile?.rating || 0).toFixed(1)}</p><p className="text-xs text-slate-500">Average rating / 5</p></div>
            <div><p className="text-3xl font-bold text-brand-navy">{providerProfile?.reviewCount || 0}</p><p className="text-xs text-slate-500">Customer reviews</p></div>
          </div>
          <Link href="/provider/reviews" className="mt-3 inline-block text-sm text-brand-orange">View All Reviews</Link>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-brand-navy">My Services</h3>
            <Link href="/provider/services" className="text-sm text-brand-orange">Manage Services</Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(providerProfile?.services || []).length === 0 && (
              <p className="text-sm text-slate-500 col-span-full">No services selected. Go to Manage Services to add services you offer.</p>
            )}
            {(providerProfile?.services || []).map((s: { _id: string; slug: string; name: string; icon: string; color?: string }) => (
              <div key={s._id} className="flex items-center justify-between rounded-xl border p-3">
                <div className="flex items-center gap-3">
                  <ServiceIcon name={s.icon} className={s.color || 'bg-orange-100 text-brand-orange'} />
                  <span className="font-medium text-sm">{s.name}</span>
                </div>
                <span className="text-xs px-2 py-1 rounded-full bg-green-100 text-green-700">Active</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Banner */}
      <Card className="flex items-center justify-between bg-gradient-to-r from-orange-50 to-amber-50 p-6">
        <div className="flex items-center gap-4">
          <div className="rounded-full bg-brand-orange p-3">
            <Award className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="font-bold text-brand-navy">Become a Top Rated Provider</p>
            <p className="text-sm text-slate-600">Complete more bookings and get 5 star reviews to unlock more benefits.</p>
          </div>
        </div>
        <Button className="bg-brand-orange hover:bg-brand-orange/90">Know More</Button>
      </Card>
    </div>
  );
}
