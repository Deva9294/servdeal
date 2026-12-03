'use client';

import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/lib/utils';
import { Calendar, CheckCircle, Clock, Wallet, ChevronRight, MapPin, Car, Star, Award } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import toast from 'react-hot-toast';
import { useState } from 'react';
import Link from 'next/link';
import { ServiceIcon } from '@/components/services/ServiceIcon';

export default function ProviderDashboard() {
  const qc = useQueryClient();
  const [locLoading, setLocLoading] = useState(false);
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

  const { data: wallet } = useQuery({
    queryKey: ['wallet'],
    queryFn: async () => {
      const res = await api.get('/payments/wallet');
      return res.data.data;
    },
  });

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
  const pending = bookings?.filter((b: { status: string }) => b.status === 'pending' || b.status === 'confirmed').length || 0;
  const walletBalance = wallet?.balance || 0;
  const upcomingBookings = (bookings || []).filter((b: { status: string }) => b.status === 'confirmed' || b.status === 'pending');

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Bookings', value: String(totalBookings), sub: 'This Month', trend: '+18%', icon: Calendar, color: 'bg-blue-50 text-blue-600' },
          { label: 'Completed Bookings', value: String(completed), sub: 'This Month', trend: '+20%', icon: CheckCircle, color: 'bg-green-50 text-green-600' },
          { label: 'Pending Bookings', value: String(pending), sub: 'Today', trend: null, icon: Clock, color: 'bg-orange-50 text-orange-600' },
          { label: 'Wallet Balance', value: formatCurrency(walletBalance), sub: 'Available', trend: null, icon: Wallet, color: 'bg-purple-50 text-purple-600' },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-500">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold text-brand-navy">{stat.value}</p>
                {stat.trend ? (
                  <p className="mt-1 text-xs text-green-600 flex items-center gap-1">
                    <TrendingUp className="h-3 w-3" /> {stat.trend} <span className="text-slate-400">from last month</span>
                  </p>
                ) : (
                  <Link href="/provider/bookings" className="mt-1 text-xs text-brand-orange inline-block">View all bookings</Link>
                )}
              </div>
              <div className={`rounded-full p-3 ${stat.color}`}>
                <stat.icon className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Location Card */}
      <Card className="flex items-center gap-4 bg-brand-navy p-5 text-white">
        <div className="rounded-full bg-brand-orange p-3">
          <Car className="h-6 w-6 text-white" />
        </div>
        <div className="flex-1">
          <p className="font-semibold">My Live Location</p>
          {providerProfile?.currentLocation?.coordinates ? (
            <p className="text-sm text-white/70">
              Lat: {providerProfile.currentLocation.coordinates[1].toFixed(5)}, Lng: {providerProfile.currentLocation.coordinates[0].toFixed(5)}
            </p>
          ) : (
            <p className="text-sm text-white/70">Location not set — update to show on customer map</p>
          )}
        </div>
        <Button variant="outline" size="sm" className="border-white/30 text-white hover:bg-white/20" onClick={updateLocation} disabled={locLoading}>
          <MapPin className="h-4 w-4 mr-1" />
          {locLoading ? 'Updating...' : 'Update'}
        </Button>
      </Card>

      {/* Earnings + Upcoming Bookings */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-brand-navy">Wallet Overview</h3>
          <p className="mt-2 text-xs text-slate-500">Recorded wallet figures; these are not a job payout statement.</p>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t pt-4 text-sm">
            <div><p className="text-xs text-slate-500">Wallet Balance</p><p className="font-bold text-brand-navy">{formatCurrency(walletBalance)}</p></div>
            <div><p className="text-xs text-slate-500">Total Credited</p><p className="font-bold text-green-600">{formatCurrency(wallet?.totalCredited || 0)}</p></div>
          </div>
          <Link href="/provider/earnings" className="mt-3 inline-block text-sm text-brand-orange">View Wallet Transactions</Link>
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
          <div className="mt-4 flex items-center gap-4">
            <div className="relative">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="42" stroke="#e2e8f0" strokeWidth="8" fill="none" />
                <circle cx="50" cy="50" r="42" stroke="#22c55e" strokeWidth="8" fill="none" strokeDasharray={`${4.8 / 5 * 264} 264`} strokeLinecap="round" />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-brand-navy">4.8</span>
                <span className="text-[10px] text-slate-500">out of 5</span>
              </div>
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-1">
                {[1,2,3,4,5].map((s) => (
                  <Star key={s} className="h-4 w-4 fill-brand-orange text-brand-orange" />
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-1">(245 Reviews)</p>
              <Link href="/provider/reviews" className="mt-2 inline-block text-sm text-brand-orange">View All Reviews</Link>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            {[
              { stars: 5, count: 180 },
              { stars: 4, count: 45 },
              { stars: 3, count: 15 },
              { stars: 2, count: 3 },
              { stars: 1, count: 2 },
            ].map((r) => (
              <div key={r.stars} className="flex items-center gap-2 text-xs">
                <span className="w-8 text-right text-slate-600">{r.stars} Star</span>
                <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-green-500 transition-all" style={{ width: `${(r.count / 245) * 100}%` }} />
                </div>
                <span className="w-6 text-slate-500">{r.count}</span>
              </div>
            ))}
          </div>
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
