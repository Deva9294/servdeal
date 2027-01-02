'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { ServiceIcon } from '@/components/services/ServiceIcon';
import { formatCurrency } from '@/lib/utils';
import { payWithPayU } from '@/lib/payu';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Calendar, MapPin, CreditCard, Users } from 'lucide-react';

const NearbyMap = dynamic(
  () => import('@/components/maps/NearbyMap').then((mod) => mod.NearbyMap),
  { ssr: false }
);

type ActiveService = { _id: string; name: string; slug: string; icon?: string; image?: string; basePrice: number; shortDescription?: string; description?: string };

type NearbyProvider = {
  _id: string;
  fullName?: string;
  shopName?: string;
  distance?: number;
  rating?: number;
  experienceYears?: number;
  profilePicture?: string;
  currentLocation?: { coordinates?: [number, number] };
  isAvailable?: boolean;
  isPricingConfigured?: boolean;
  availabilityReason?: string;
  pricingQuote?: {
    serviceFee: number;
    labourCharge: number;
    travelRatePerKm: number;
    travelDistanceKm: number;
    travelCharge: number;
    estimatedTotal: number;
  };
};

function BookForm() {
  const router = useRouter();
  const params = useSearchParams();
  const slug = params.get('service') || '';
  const [service, setService] = useState<ActiveService | null>(null);
  const [serviceLoading, setServiceLoading] = useState(true);

  const [date, setDate] = useState('');
  const [time, setTime] = useState('10:00');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [providers, setProviders] = useState<NearbyProvider[]>([]);
  const providerRequestId = useRef(0);
  const [selectedProvider, setSelectedProvider] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'payu' | 'cod'>('payu');
  const [walletBalance, setWalletBalance] = useState(0);
  const [dealCoinBalance, setDealCoinBalance] = useState(0);
  const [dealCoinsToRedeem, setDealCoinsToRedeem] = useState(0);
  const [walletLoading, setWalletLoading] = useState(true);
  const [payuEnabled, setPayuEnabled] = useState(false);

  const selectedProviderDetails = providers.find((provider) => provider._id === selectedProvider);
  const selectedQuote = selectedProviderDetails?.pricingQuote;
  const price = selectedQuote?.serviceFee ?? service?.basePrice ?? 0;
  const requestedProvider = params.get('provider') || '';
  const estimatedAdvance = selectedQuote ? Math.round((selectedQuote.travelCharge + selectedQuote.labourCharge + (paymentMethod === 'payu' ? selectedQuote.serviceFee : 0)) * 100) / 100 : 0;
  const maxCoinRedemption = selectedQuote
    ? Math.floor(Math.min(selectedQuote.estimatedTotal * 0.2, estimatedAdvance) * 100)
    : 0;
  const appliedDealCoins = dealCoinsToRedeem >= 1000
    ? Math.min(dealCoinsToRedeem, dealCoinBalance, maxCoinRedemption)
    : 0;
  const dealCoinDiscount = appliedDealCoins >= 1000 ? appliedDealCoins / 100 : 0;
  const adjustedAdvance = Math.max(0, Math.round((estimatedAdvance - dealCoinDiscount) * 100) / 100);
  const walletContribution = Math.min(walletBalance, adjustedAdvance);
  const onlineDue = Math.max(0, Math.round((adjustedAdvance - walletContribution) * 100) / 100);

  useEffect(() => {
    let active = true;
    if (!slug) {
      setService(null);
      setServiceLoading(false);
      return () => { active = false; };
    }
    setServiceLoading(true);
    const loadActiveService = async () => {
      try {
        // Prefer the canonical slug endpoint, then fall back to the live active
        // catalogue in case an older service card points to a renamed slug.
        const detail = await api.get(`/services/${encodeURIComponent(slug)}`, {
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (active && detail.data?.data?.isActive !== false) {
          setService(detail.data?.data || null);
          return;
        }
      } catch {
        // Resolve from the active catalogue below.
      }
      try {
        const catalogue = await api.get('/services', {
          headers: { 'Cache-Control': 'no-cache' },
          params: { _ts: Date.now() },
        });
        const services = Array.isArray(catalogue.data?.data) ? catalogue.data.data : [];
        const normalizedSlug = decodeURIComponent(slug).trim().toLowerCase();
        const match = services.find((item: ActiveService & { isActive?: boolean }) =>
          item.isActive !== false && String(item.slug || '').trim().toLowerCase() === normalizedSlug
        );
        if (active) setService(match || null);
      } catch {
        if (active) setService(null);
      }
    };
    loadActiveService().finally(() => { if (active) setServiceLoading(false); });
    return () => { active = false; };
  }, [slug]);

  const requestCoords = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error('Location not supported on this device');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => toast.error('Enable live location to find nearby providers within 20 km'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  const loadProviders = useCallback(async (lat: number, lng: number) => {
    const requestId = ++providerRequestId.current;
    if (!service) { setProviders([]); return; }
    try {
      const { data } = await api.get('/providers/nearby', {
        params: {
          lat, lng, category: slug,
          ...(date ? { scheduledAt: new Date(`${date}T${time}:00`).toISOString(), timeSlot: time } : {}),
        },
      });
      // Ignore older responses that finish after a newer location/schedule request.
      if (requestId !== providerRequestId.current) return;
      const nextProviders = Array.isArray(data.data) ? data.data : [];
      setProviders(nextProviders);
      setSelectedProvider((current) => {
        if (current && nextProviders.some((provider: NearbyProvider) => provider._id === current && provider.isAvailable !== false)) return current;
        const requested = nextProviders.find((provider: NearbyProvider) => provider._id === requestedProvider && provider.isAvailable !== false);
        return requested?._id || '';
      });
      if (!nextProviders.length) toast.error('No available providers within 20 km for this service');
    } catch (err: unknown) {
      if (requestId !== providerRequestId.current) return;
      // Preserve the last successful list on temporary network/API errors.
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || 'Could not refresh nearby providers. Showing the last available results.');
    }
  }, [slug, service, date, time, requestedProvider]);

  useEffect(() => {
    if (coords && service) loadProviders(coords.lat, coords.lng);
    else setProviders([]);
  }, [coords, slug, service, date, time, loadProviders]);

  useEffect(() => { requestCoords(); }, [requestCoords]);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/payments/wallet'), api.get('/payments/config'), api.get('/deal-coins/me')])
      .then(([walletRes, configRes, coinsRes]) => {
        if (!active) return;
        setWalletBalance(Math.max(0, Number(walletRes.data?.data?.balance || 0)));
        setPayuEnabled(Boolean(configRes.data?.payu?.enabled));
        setDealCoinBalance(Math.max(0, Number(coinsRes.data?.data?.totalCoins || 0)));
      })
      .catch(() => { if (active) toast.error('Wallet balance could not be loaded. Please refresh before booking.'); })
      .finally(() => { if (active) setWalletLoading(false); });
    return () => { active = false; };
  }, []);

  const handleBook = async () => {
    if (!service) {
      toast.error('This service is not active in the current catalogue. Please choose an available service.');
      return;
    }
    if (!date || !time || !address || !city.trim()) {
      toast.error('Please select date and address');
      return;
    }
    if (!coords) {
      toast.error('Live location is required');
      return;
    }
    if (!selectedProvider) {
      toast.error('Select a nearby available provider');
      return;
    }

    setLoading(true);
    try {
      const scheduledAt = new Date(`${date}T${time}:00`);
      if (scheduledAt.getTime() <= Date.now()) { toast.error('Choose a future date and time'); return; }
      const { data } = await api.post('/bookings', {
        serviceId: service._id,
        providerId: selectedProvider,
        scheduledAt,
        time,
        estimatedAmount: price,
        paymentMethod,
        dealCoinsToRedeem: appliedDealCoins,
        address: {
          line1: address,
          city,
          state: '',
          pincode: '',
          lat: coords.lat,
          lng: coords.lng,
        },
      });

      const booking = data.data;
      setWalletBalance(Math.max(0, Number(data.walletBalance ?? (walletBalance - Number(data.walletPaidAmount || 0)))));
      setDealCoinBalance((current) => Math.max(0, current - Number(data.dealCoinsRedeemed || 0)));
      if (data.requiresPayment && data.payu) {
        const walletPart = Number(data.walletPaidAmount || 0);
        const onlinePart = Number(data.onlinePaidAmount ?? data.advanceAmount ?? 0);
        toast.loading(
          `Wallet ₹${walletPart.toFixed(2)} + Online ₹${onlinePart.toFixed(2)}. Complete the remaining payment...`,
          { id: 'payu' }
        );
        const intent = await payWithPayU({ payuPayload: data.payu });
        toast.dismiss('payu');
        router.push(`/dashboard/bookings/success/${booking._id}?upiIntent=${encodeURIComponent(intent.intentURIData)}`);
        return;
      }

      if (Number(data.walletPaidAmount || 0) > 0) {
        toast.success(`₹${Number(data.walletPaidAmount).toFixed(2)} paid from wallet. Booking ${booking.bookingId} confirmed!`);
      } else {
        toast.success(`Booking ${booking.bookingId} confirmed!`);
      }
      router.push(`/dashboard/bookings/${booking._id}`);
    } catch (err: unknown) {
      const res = (err as { response?: { status?: number; data?: { message?: string } } })?.response;
      if (res?.status === 401) {
        toast.error('Please login to book');
        router.push(`/login?redirect=/dashboard/book?service=${slug}`);
      } else {
        toast.error(res?.data?.message || 'Booking failed');
      }
    } finally {
      setLoading(false);
    }
  };

  const mapPoints = coords
    ? providers.filter((p) => p.currentLocation?.coordinates?.length === 2).slice(0, 20).map((p) => ({
      id: p._id,
      label: p.shopName || p.fullName || 'Provider',
      lat: p.currentLocation!.coordinates![1],
      lng: p.currentLocation!.coordinates![0],
      meta: `${p.distance || '?'} km · ★ ${p.rating || 0}`,
    }))
    : [];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Book Service" description="Select provider, schedule, pay and confirm" />

      <Card className="flex items-center gap-4 p-4">
        {service?.image ? <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl"><img src={service.image} alt={service.name} className="h-full w-full object-cover" /></div> : <ServiceIcon name={service?.icon || 'Wrench'} className="bg-orange-100 text-brand-orange" />}
        <div>
          <p className="font-semibold text-brand-navy">{serviceLoading ? 'Loading service…' : service?.name || (slug ? 'Service unavailable' : 'Select a service')}</p>
          <p className="text-lg font-bold text-brand-orange">{selectedQuote ? formatCurrency(selectedQuote.serviceFee) : 'Select provider to see price'}</p>
          <p className="text-xs text-slate-500">{selectedQuote ? 'Selected provider ka own service fee' : 'Final price selected provider ke dashboard rate ke hisaab se hoga'}</p>
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <h3 className="font-semibold flex items-center gap-2">
          <MapPin className="h-5 w-5 text-brand-orange" /> Live Location
        </h3>
        <p className="text-sm text-slate-500">
          {coords
            ? `Location captured (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
            : 'Fetching your live location...'}
        </p>
        <Button variant="outline" size="sm" onClick={requestCoords}>Refresh Location</Button>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold flex items-center gap-2">
            <Users className="h-5 w-5 text-brand-orange" /> Nearby Providers (20 km)
          </h3>
          <span className="text-xs text-slate-500">{providers.length} available</span>
        </div>
        {coords && mapPoints.length > 0 ? <NearbyMap points={mapPoints} center={[coords.lat, coords.lng]} /> : null}
        <div className="space-y-2">
          {providers.map((p) => (
            <label
              key={p._id}
              className={`flex items-center justify-between rounded-xl border p-3 ${p.isAvailable === false ? 'cursor-not-allowed opacity-70 bg-slate-50' : 'cursor-pointer'} ${
                selectedProvider === p._id ? 'border-brand-orange bg-orange-50' : ''
              }`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name="provider"
                  checked={selectedProvider === p._id}
                  disabled={p.isAvailable === false || p.isPricingConfigured === false}
                  onChange={() => setSelectedProvider(p._id)}
                />
                <div>
                  <p className="font-medium">{p.shopName || p.fullName || 'Provider'}</p>
                  <p className="text-xs text-slate-500">
                    {p.distance} km · {p.experienceYears || 0} yrs · ★ {p.rating || 0}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-brand-orange">
                    Service {formatCurrency(p.pricingQuote?.serviceFee ?? 0)} · Labour {formatCurrency(p.pricingQuote?.labourCharge ?? 0)} · Travel {formatCurrency(p.pricingQuote?.travelCharge ?? 0)}
                  </p>
                  <p className="text-sm font-bold text-brand-navy">Estimated total: {formatCurrency(p.pricingQuote?.estimatedTotal ?? 0)}</p>
                  {p.isPricingConfigured === false ? <p className="mt-1 text-xs font-medium text-amber-700">Provider has not set this service price yet</p> : p.isAvailable === false ? <p className="mt-1 text-xs font-medium text-amber-700">{p.availabilityReason || 'Currently busy · not bookable for this slot'}</p> : <p className="mt-1 text-xs font-medium text-green-700">Available for booking</p>}
                </div>
              </div>
            </label>
          ))}
          {!providers.length && coords ? (
            <p className="text-sm text-slate-500">No online verified providers within 20 km.</p>
          ) : null}
        </div>
      </Card>

      {selectedProviderDetails && selectedQuote ? (
        <Card className="space-y-3 border-brand-orange/40 bg-orange-50/40 p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold text-brand-navy">Price estimate</h3>
            <span className="text-xs text-slate-500">Provider-set pricing</span>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><span>Service fee</span><strong>{formatCurrency(selectedQuote.serviceFee)}</strong></div>
            <div className="flex justify-between gap-3"><span>Labour charge</span><strong>{formatCurrency(selectedQuote.labourCharge)}</strong></div>
            <div className="flex justify-between gap-3"><span>Travel ({selectedQuote.travelDistanceKm.toFixed(2)} km × {formatCurrency(selectedQuote.travelRatePerKm)}/km)</span><strong>{formatCurrency(selectedQuote.travelCharge)}</strong></div>
            <div className="border-t border-orange-200 pt-3 flex justify-between gap-3 text-base"><strong>Estimated total</strong><strong className="text-brand-orange">{formatCurrency(selectedQuote.estimatedTotal)}</strong></div>
          </div>
          <p className="text-xs text-slate-600">Final amount may change only if additional work or parts are approved and recorded by the provider.</p>
        </Card>
      ) : null}

      <Card className="space-y-4 p-5">
        <h3 className="font-semibold flex items-center gap-2"><Calendar className="h-5 w-5 text-brand-orange" /> Schedule</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} min={new Date().toISOString().split('T')[0]} />
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <h3 className="font-semibold flex items-center gap-2"><MapPin className="h-5 w-5 text-brand-orange" /> Service Address</h3>
        <Input placeholder="House no., street, landmark" value={address} onChange={(e) => setAddress(e.target.value)} />
        <Input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
      </Card>

      <Card className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold flex items-center gap-2"><CreditCard className="h-5 w-5 text-brand-orange" /> Payment method</h3>
          <span className="text-sm font-semibold text-brand-navy">Wallet: {walletLoading ? 'Loading…' : formatCurrency(walletBalance)}</span>
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3">
          <input type="radio" name="paymentMethod" value="payu" checked={paymentMethod === "payu"} onChange={() => setPaymentMethod("payu")} className="mt-1" />
          <span><span className="block font-medium text-slate-800">Pay online</span><span className="block text-xs text-slate-500">Pay the required advance online, including estimated parts.</span></span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3">
          <input type="radio" name="paymentMethod" value="cod" checked={paymentMethod === "cod"} onChange={() => setPaymentMethod("cod")} className="mt-1" />
          <span><span className="block font-medium text-slate-800">COD for parts</span><span className="block text-xs text-slate-500">Pay travel and labour advance online. Pay parts cost in cash after the work.</span></span>
        </label>
        {selectedQuote ? (
          <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm space-y-2">
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold text-slate-900">Use Deal Coins</p>
              <span className="text-xs text-slate-600">Balance: {dealCoinBalance.toLocaleString('en-IN')}</span>
            </div>
            <p className="text-xs text-slate-600">1,000 coins minimum · 100 coins = ₹1 · maximum 20% of booking payable amount. Coins stay reserved while a PayU retry is available; they return when the failed booking is removed.</p>
            <Input
              type="number"
              min="0"
              step="1"
              value={dealCoinsToRedeem ? String(dealCoinsToRedeem) : ''}
              onChange={(event) => setDealCoinsToRedeem(Math.max(0, Math.floor(Number(event.target.value) || 0)))}
              placeholder="Enter coins to redeem (minimum 1000)"
            />
            {dealCoinsToRedeem > 0 && dealCoinsToRedeem < 1000 ? <p className="text-xs text-amber-700">At least 1,000 coins are required.</p> : null}
            {dealCoinsToRedeem >= 1000 && appliedDealCoins < 1000 ? <p className="text-xs text-amber-700">Not enough eligible coins or this booking is below the minimum redemption value.</p> : null}
            {appliedDealCoins >= 1000 ? <div className="flex justify-between font-semibold text-violet-800"><span>Deal Coins discount ({appliedDealCoins.toLocaleString('en-IN')} coins)</span><strong>− {formatCurrency(dealCoinDiscount)}</strong></div> : null}
          </div>
        ) : null}
        {selectedQuote ? (
          <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm space-y-2">
            <p className="font-semibold text-brand-navy">Payment breakdown (wallet is used first)</p>
            <div className="flex justify-between"><span>Advance required</span><strong>{formatCurrency(estimatedAdvance)}</strong></div>
            {dealCoinDiscount > 0 ? <div className="flex justify-between text-violet-800"><span>Deal Coins discount</span><strong>− {formatCurrency(dealCoinDiscount)}</strong></div> : null}
            {dealCoinDiscount > 0 ? <div className="flex justify-between"><span>After Deal Coins</span><strong>{formatCurrency(adjustedAdvance)}</strong></div> : null}
            <div className="flex justify-between text-green-700"><span>Wallet deduction</span><strong>− {formatCurrency(walletContribution)}</strong></div>
            <div className="flex justify-between"><span>PayU amount now</span><strong>{formatCurrency(onlineDue)}</strong></div>
            <div className="border-t border-orange-200 pt-2 flex justify-between font-bold"><span>Wallet balance after booking</span><strong>{formatCurrency(Math.max(0, walletBalance - walletContribution))}</strong></div>
            {onlineDue === 0 ? <p className="text-xs text-green-700">Your wallet covers the full advance. No PayU payment is needed.</p> : <p className="text-xs text-slate-600">Only the remaining amount will be collected through PayU.</p>}
          </div>
        ) : <p className="text-xs text-slate-500">Select a provider to see wallet deduction and remaining payment.</p>}
        {!payuEnabled && selectedQuote && onlineDue > 0 ? <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">PayU is not configured. Add sufficient wallet balance or contact support before booking.</p> : null}
      </Card>

      {!serviceLoading && !service ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Choose an active service from the ServDeal service catalogue before booking.</p> : null}
      <Button className="w-full" size="lg" onClick={handleBook} disabled={loading || walletLoading || serviceLoading || !service || !providers.some((p) => p._id === selectedProvider && p.isAvailable !== false) || (!payuEnabled && onlineDue > 0)}>
        {loading ? 'Processing...' : paymentMethod === 'cod' ? 'Pay advance & Book (COD parts)' : 'Pay advance & Book'}
      </Button>
    </div>
  );
}

export default function BookPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <BookForm />
    </Suspense>
  );
}
