'use client';

import dynamic from 'next/dynamic';

const MapCanvas = dynamic(
  () => import('@/components/maps/MapCanvas').then((module) => module.MapCanvas),
  { ssr: false, loading: () => <div className="h-80 animate-pulse rounded-2xl bg-slate-100" /> },
);

type NearbyMapWorker = {
  _id: string;
  user?: { name?: string; city?: string };
  mapLocation?: { lat: number; lng: number; precision: 'approximate' };
  distanceKm?: number;
};

export default function NearbyWorkersMap({
  center,
  workers,
}: {
  center: { lat: number; lng: number };
  workers: NearbyMapWorker[];
}) {
  const markers = [
    { id: 'customer-location', position: [center.lat, center.lng] as [number, number], label: 'Your location', color: '#2563eb' },
    ...workers.filter((worker) => worker.mapLocation).map((worker) => ({
      id: worker._id,
      position: [worker.mapLocation!.lat, worker.mapLocation!.lng] as [number, number],
      label: `${worker.user?.name || 'Verified worker'} · ${worker.distanceKm ?? '—'} km · Online & verified`,
      color: '#16a34a',
    })),
  ];

  return (
    <section className="mt-8 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-brand-navy">Nearby online workers map</h2>
          <p className="mt-1 text-sm text-slate-500">Green pins show verified workers currently online. Locations are approximate for worker privacy.</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">● {workers.length} online & verified</span>
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <MapCanvas
          center={[center.lat, center.lng]}
          zoom={12}
          markers={markers}
          radiusMeters={20_000}
          className="h-80 w-full rounded-xl"
        />
      </div>
      <p className="text-xs text-slate-500">Map pins are intentionally rounded and do not reveal a worker's exact home address or live GPS coordinates.</p>
    </section>
  );
}
