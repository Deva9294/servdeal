'use client';

import Link from 'next/link';
import { Search, RotateCcw, MapPin, Headphones, ChevronRight, Star, Wrench, Phone, Navigation, User } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import { getServiceImage } from '@/lib/serviceImages';
import { formatCurrency } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import { useState, useCallback } from 'react';

const quickActions = [
  { icon: RotateCcw, label: 'Book Again', desc: 'Repeat last booking', href: '/dashboard/bookings' },
  { icon: MapPin, label: 'Track Booking', desc: 'Live on map', href: '/dashboard/bookings/track' },
  { icon: MapPin, label: 'My Addresses', desc: 'Manage locations', href: '/dashboard/addresses' },
  { icon: Search, label: 'Find Workers', desc: 'Discover nearby workers', href: '/workers/find' },
  { icon: Headphones, label: 'Help & Support', desc: '24/7 assistance', href: '/dashboard/support' },
];

const bookingTabs = ['All', 'Upcoming', 'Ongoing', 'Completed', 'Cancelled'] as const;

const offers = [
  { title: 'FLAT ₹100 OFF', code: 'AC100', desc: 'On AC Repair Services', bg: 'bg-orange-50' },
  { title: '20% OFF', code: 'PLUMB20', desc: 'On Plumbing Services', bg: 'bg-blue-50' },
];

function getNearbyServices(providers: NearbyProvider[]) {
  const seen = new Set<string>();
  const services: { name: string; slug: string; icon: string; color: string; image?: string; price: string }[] = [];
  for (const provider of providers || []) {
    for (const service of provider.services || []) {
      const configured = (provider.servicePricing || []).find((item) =>
        String(typeof item.service === 'string' ? item.service : item.service?._id || '') === String(service._id || '')
      );
      if (!configured || seen.has(service.slug)) continue;
      seen.add(service.slug);
      services.push({
        name: service.name,
        slug: service.slug,
        icon: service.icon || 'Wrench',
        color: service.color || 'bg-orange-100 text-brand-orange',
        image: service.image,
        price: formatCurrency(Number(configured.serviceFee || 0)),
      });
      if (services.length >= 8) break;
    }
    if (services.length >= 8) break;
  }
  return services;
}

interface NearbyProvider {
  _id: string;
  user?: { name?: string; avatar?: string };
  shopName?: string;
  shopAddress?: { city?: string };
  isOnline?: boolean;
  rating?: number;
  experienceYears?: number;
  categories?: string[];
  services?: { _id?: string; name: string; slug: string; icon?: string; color?: string; image?: string; basePrice?: number }[];
  servicePricing?: { service?: string | { _id?: string }; serviceFee: number }[];
  distance?: number;
  currentLocation?: { coordinates?: [number, number] };
}

export default function CustomerDashboard() {
  const { user } = useAuth();
  const displayName = user?.name || 'there';
  const [activeTab, setActiveTab] = useState<string>('All');
  const [serviceSearch, setServiceSearch] = useState('');
  const [nearbyService, setNearbyService] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [requestingLoc, setRequestingLoc] = useState(false);

  const requestLocation = useCallback(() => {
    setRequestingLoc(true);
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      setRequestingLoc(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setRequestingLoc(false);
      },
      (err) => {
        setLocationError(err.message || 'Unable to retrieve your location.');
        setRequestingLoc(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }, []);

  const { data: activeServices = [] } = useQuery({
    queryKey: ['active-services', 'nearby-filter'],
    queryFn: async () => {
      const res = await api.get('/services');
      return res.data.data || [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: bookings, isLoading: bookingsLoading } = useQuery({
    queryKey: ['bookings', 'dashboard-recent'],
    queryFn: async () => {
      const res = await api.get('/bookings/my?limit=10');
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

  const {
    data: nearbyProviders,
    isLoading: nearbyLoading,
    isError: nearbyErrorState,
    error: nearbyError,
    refetch: refetchNearby,
  } = useQuery({
    queryKey: ['nearby-providers', location?.lat, location?.lng, nearbyService],
    queryFn: async () => {
      if (!location) return [];
      const res = await api.get('/providers/nearby', {
        params: { lat: location.lat, lng: location.lng, ...(nearbyService ? { service: nearbyService } : {}) },
      });
      return res.data.data || [];
    },
    enabled: !!location,
    // Provider online status can change while the customer dashboard stays open.
    // Refresh discovery periodically instead of showing a stale empty result.
    // Keep the last successful provider list visible while background refresh runs.
    // A short discovery refresh should not make provider cards blink in and out.
    placeholderData: (previousData) => previousData,
    refetchInterval: location ? 30000 : false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 10000,
    retry: 2,
  });

  const filteredBookings = (bookings || []).filter((b: { status: string }) => {
    if (activeTab === 'All') return true;
    if (activeTab === 'Upcoming') return ['pending', 'upcoming'].includes(b.status);
    if (activeTab === 'Ongoing') return ['on_the_way', 'arrived', 'in_progress'].includes(b.status);
    if (activeTab === 'Completed') return ['completed', 'paid'].includes(b.status);
    if (activeTab === 'Cancelled') return b.status === 'cancelled';
    return true;
  });

  const lastCompleted = (bookings || []).find((b: { status: string }) => b.status === 'completed');
  const matchingServices = serviceSearch.trim().length >= 2
    ? activeServices.filter((service: { name: string; slug: string; description?: string; shortDescription?: string }) =>
        service.name.toLowerCase().includes(serviceSearch.trim().toLowerCase())
        || (service.description || service.shortDescription || '').toLowerCase().includes(serviceSearch.trim().toLowerCase())
      ).slice(0, 6)
    : [];

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {/* Hero */}
        <Card className="overflow-hidden bg-gradient-to-r from-orange-50 to-white p-6 lg:p-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1">
              <h1 className="text-2xl font-bold text-brand-navy">Hi {displayName}, How can we help you today?</h1>
              <div className="relative mt-4 max-w-xl">
                <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <Input placeholder="Search for a service..." value={serviceSearch} onChange={(e) => setServiceSearch(e.target.value)} className="pl-10" />
                {serviceSearch.trim().length >= 2 && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-xl border bg-white shadow-lg">
                    {matchingServices.length ? matchingServices.map((service: { slug: string; name: string; basePrice: number; image?: string }) => (
                      <Link key={service.slug} href={'/services/' + service.slug} onClick={() => setServiceSearch('')} className="block border-b px-4 py-3 text-sm last:border-0 hover:bg-orange-50">
                        <span className="inline-flex items-center gap-2 font-semibold text-brand-navy"><img src={getServiceImage(service)} alt="" className="h-9 w-9 rounded-lg object-cover ring-1 ring-slate-200" />{service.name}</span>
                        
                      </Link>
                    )) : <p className="px-4 py-3 text-sm text-slate-500">No matching services found.</p>}
                  </div>
                )}
              </div>
            </div>
            <div className="hidden lg:flex items-center justify-center">
              <div className="relative">
                <img
                  src="https://images.unsplash.com/photo-1621905251189-08b45d6e691e?w=320&h=320&fit=crop&crop=faces"
                  alt="Service Professional"
                  className="h-32 w-32 rounded-2xl object-cover shadow-lg"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                    const fallback = (e.target as HTMLImageElement).parentElement?.querySelector('.fallback');
                    if (fallback) (fallback as HTMLElement).style.display = 'flex';
                  }}
                />
                <div className="fallback hidden h-32 w-32 rounded-2xl bg-brand-orange/10 items-center justify-center">
                  <Wrench className="h-12 w-12 text-brand-orange" />
                </div>
                <div className="absolute -bottom-2 -right-2 bg-green-500 text-white text-[10px] px-2 py-0.5 rounded-full font-medium shadow-sm">Verified</div>
              </div>
            </div>
          </div>
        </Card>

        {/* Services */}
        <div>
          <h2 className="mb-4 font-semibold text-brand-navy">What would you like to book?</h2>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {(activeServices as { _id: string; slug: string; name: string; icon?: string; color?: string; image?: string }[]).slice(0, 6).map((s) => (
              <Link key={s._id} href={`/services/${s.slug}`} className="flex shrink-0 flex-col items-center gap-2">
                <img src={getServiceImage(s)} alt={s.name} loading="lazy" className="h-16 w-16 rounded-2xl object-cover shadow-sm ring-1 ring-slate-200 transition duration-300 group-hover:scale-105" />
                <span className="text-xs font-medium text-center">{s.name}</span>
              </Link>
            ))}
            <Link href="/services" className="flex shrink-0 flex-col items-center gap-2">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">+</div>
              <span className="text-xs font-medium">More</span>
            </Link>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid gap-3 sm:grid-cols-2">
          {quickActions.map((a) => (
            <Link key={a.label} href={a.href}>
              <Card className="flex items-center gap-4 p-4 transition hover:shadow-lg">
                <a.icon className="h-8 w-8 text-brand-orange" />
                <div>
                  <p className="font-semibold">{a.label}</p>
                  <p className="text-xs text-slate-500">{a.desc}</p>
                </div>
              </Card>
            </Link>
          ))}
        </div>

        {/* Nearby Providers */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-brand-navy">Providers Near You</h2>
            <div className="flex items-center gap-2"><label htmlFor="nearby-service" className="text-xs text-slate-500">Service</label><select id="nearby-service" value={nearbyService} onChange={(e) => setNearbyService(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"><option value="">All services</option>{activeServices.map((service: { slug: string; name: string }) => <option key={service.slug} value={service.slug}>{service.name}</option>)}</select><span className="text-xs text-slate-500">Within 20 km</span>{location && <Button size="sm" variant="secondary" onClick={() => refetchNearby()} disabled={nearbyLoading}>Refresh</Button>}</div>
          </div>

          {!location && !locationError && !requestingLoc && (
            <>
              <Card className="flex flex-col items-center justify-center gap-4 p-8 text-center mb-6">
                <div className="rounded-full bg-orange-50 p-4">
                  <Navigation className="h-8 w-8 text-brand-orange" />
                </div>
                <div>
                  <p className="font-semibold text-brand-navy">Find nearby providers</p>
                  <p className="text-sm text-slate-500 mt-1">Allow location access to see providers within 20 km</p>
                </div>
                <Button onClick={requestLocation} className="bg-brand-orange hover:bg-brand-orange/90">Show Nearby Providers</Button>
              </Card>
              <p className="text-center text-xs text-slate-500">Provider details are shown only after you share your location, so we can enforce the 20 km service radius.</p>
            </>
          )}

          {requestingLoc && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-32" />
              ))}
            </div>
          )}

          {locationError && (
            <Card className="p-6 text-center">
              <MapPin className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 font-semibold text-brand-navy">Location access denied</p>
              <p className="text-sm text-slate-500 mt-1">{locationError}</p>
              <Button onClick={requestLocation} variant="secondary" className="mt-4">Retry</Button>
            </Card>
          )}

          {nearbyLoading && !!location && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-32" />
              ))}
            </div>
          )}

          {!nearbyLoading && location && (
            <>
              {nearbyErrorState ? (
                <Card className="p-6 text-center">
                  <p className="font-semibold text-brand-navy">Nearby providers could not be loaded</p>
                  <p className="mt-1 text-sm text-slate-500">{(nearbyError as Error)?.message || 'Please check your connection and try again.'}</p>
                  <Button onClick={() => refetchNearby()} variant="secondary" className="mt-4" disabled={nearbyLoading}>Try Again</Button>
                </Card>
              ) : (nearbyProviders || []).length === 0 ? (
                <Card className="p-6 text-center">
                  <User className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 font-semibold text-brand-navy">No providers nearby</p>
                  <p className="text-sm text-slate-500 mt-1">We couldn&apos;t find any providers within 20 km of your location.</p>
                  <Button onClick={requestLocation} variant="secondary" className="mt-4">Refresh Location</Button>
                </Card>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(nearbyProviders || []).map((p: NearbyProvider) => (
                    <Card key={p._id} className="p-4 hover:shadow-lg transition cursor-pointer">
                      <div className="flex items-center gap-3">
                        {p.user?.avatar ? (
                          <img src={p.user.avatar} alt={p.user?.name || 'Provider'} className="h-12 w-12 rounded-full object-cover" />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange/10 text-brand-orange font-bold">
                            {(p.user?.name || 'P').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold truncate">{p.user?.name || 'Provider'}</p>
                          {p.shopName?.trim() && <p className="truncate text-xs font-semibold text-brand-orange">{p.shopName}</p>}
                          <div className="flex items-center gap-1 text-xs text-slate-500">
                            <MapPin className="h-3 w-3" />
                            <span className="truncate">{p.shopAddress?.city || 'Nearby'}</span>
                          </div>
                        </div>
                        <Badge status="active" className="text-[10px] px-2 py-0.5">Online</Badge>
                      </div>
                      <div className="mt-3 flex items-center gap-3 text-sm">
                        <div className="flex items-center gap-1">
                          <Star className="h-4 w-4 text-amber-400 fill-amber-400" />
                          <span className="font-medium">{p.rating?.toFixed(1) || '0.0'}</span>
                        </div>
                        <div className="flex items-center gap-1 text-slate-500">
                          <Phone className="h-4 w-4" />
                          <span>{p.distance ?? '—'} km · {p.experienceYears || 0} yrs exp</span>
                        </div>
                      </div>
                      {p.categories && p.categories.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {p.categories.slice(0, 3).map((svc) => (
                            <span key={svc} className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{svc}</span>
                          ))}
                          {p.categories.length > 3 && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">+{p.categories.length - 3}</span>
                          )}
                        </div>
                      )}
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <Link href={`/dashboard/providers/${p._id}`}>
                          <Button size="sm" variant="secondary" className="w-full text-xs">View Profile</Button>
                        </Link>
                        <Link href={`/dashboard/book?provider=${p._id}&service=${nearbyService || p.categories?.[0] || 'electrician'}`}>
                          <Button size="sm" className="w-full text-xs bg-brand-orange hover:bg-brand-orange/90">Book Now</Button>
                        </Link>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* My Bookings with Tabs */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-brand-navy">My Bookings</h2>
            <Link href="/dashboard/bookings" className="text-sm text-brand-orange">View All</Link>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-3">
            {bookingTabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                  activeTab === tab
                    ? 'bg-brand-orange text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="space-y-3">
            {bookingsLoading ? (
              <Skeleton className="h-24" />
            ) : (
              filteredBookings.slice(0, 5).map((b: { _id: string; bookingId: string; service: { name: string; slug?: string; icon?: string }; status: string; scheduledAt: string; address?: { city?: string }; estimatedAmount?: number; finalAmount?: number }) => {
                return (
                  <Link key={b._id} href={`/dashboard/bookings/${b._id}`}>
                    <Card className="flex items-center gap-4 p-4">
                      <ServiceIcon name={b.service?.icon || 'Wrench'} className="bg-amber-100" />
                      <div className="flex-1">
                        <p className="font-semibold">{b.service?.name}</p>
                        <p className="text-xs text-slate-500">#{b.bookingId} · {new Date(b.scheduledAt).toLocaleString('en-IN')} · {b.address?.city}</p>
                      </div>
                      <Badge status={b.status} className="text-xs">{b.status}</Badge>
                      <p className="font-bold">{formatCurrency(b.finalAmount ?? b.estimatedAmount ?? 0)}</p>
                      <ChevronRight className="h-5 w-5 text-slate-400" />
                    </Card>
                  </Link>
                );
              })
            )}
            {!bookingsLoading && !filteredBookings.length && (
              <p className="text-sm text-slate-500">No {activeTab.toLowerCase()} bookings. <Link href="/services" className="text-brand-orange">Book a service</Link></p>
            )}
          </div>
        </div>

        {/* Rate Last Service */}
        {lastCompleted && (
          <Card className="p-5 bg-gradient-to-r from-amber-50 to-white">
            <h3 className="font-semibold text-brand-navy">Rate Last Service</h3>
            <p className="text-sm text-slate-500 mt-1">How was your {lastCompleted.service?.name} service?</p>
            <Link href={'/dashboard/bookings/' + lastCompleted._id}>
              <Button size="sm" className="mt-3">Review This Service</Button>
            </Link>
          </Card>
        )}

        {/* Recommended - Nearby Provider Services */}
        <div>
          <h2 className="mb-4 font-semibold text-brand-navy">Recommended for You</h2>
          {nearbyProviders && nearbyProviders.length > 0 && getNearbyServices(nearbyProviders).length === 0 && (
            <p className="text-sm text-slate-500">Nearby providers haven&apos;t listed their services yet.</p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {getNearbyServices(nearbyProviders).map((r) => (
              <Link key={r.slug} href={`/services/${r.slug}`}>
                <Card className="p-4 hover:shadow-lg transition">
                  {r.image ? <img src={r.image} alt={r.name} className="h-12 w-12 rounded-xl object-cover" /> : <ServiceIcon name={r.icon} className={r.color} />}
                  <p className="mt-2 font-semibold text-sm">{r.name}</p>
                  <p className="text-xs text-slate-500">Provider price {r.price}</p>
                  <Button size="sm" className="mt-3 w-full text-xs">Book Now</Button>
                </Card>
              </Link>
            ))}
          </div>
          {(!nearbyProviders || nearbyProviders.length === 0) && (
            <p className="text-sm text-slate-500">Allow location access to see recommended services from nearby providers.</p>
          )}
        </div>
      </div>

      {/* Right Sidebar */}
      <div className="space-y-4">
        <Card className="p-5">
          <p className="text-sm text-slate-500">My Wallet</p>
          <p className="text-2xl font-bold text-brand-navy">{formatCurrency(wallet?.balance || 0)}</p>
          <Link href="/dashboard/wallet"><Button className="mt-4 w-full" size="sm">Add Money</Button></Link>
        </Card>
        <Card className="bg-brand-navy p-5 text-white">
          <p className="font-semibold">Need Help?</p>
          <p className="mt-1 text-sm text-white/70">Our support team is here 24/7</p>
          <Link href="/dashboard/support"><Button variant="secondary" className="mt-4 w-full border-white text-white" size="sm">Contact Support</Button></Link>
        </Card>

        {/* Exclusive Offers */}
        <div>
          <h3 className="font-semibold text-brand-navy mb-3">Exclusive Offers</h3>
          <div className="space-y-3">
            {offers.map((o) => (
              <Card key={o.code} className={`p-4 ${o.bg}`}>
                <p className="font-bold text-brand-orange">{o.title}</p>
                <p className="text-xs text-slate-600 mt-1">{o.desc}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs font-mono bg-white px-2 py-1 rounded border">{o.code}</span>
                  <span className="text-xs text-slate-500">T&amp;C apply</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
