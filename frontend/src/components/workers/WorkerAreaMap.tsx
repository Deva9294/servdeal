'use client';

import dynamic from 'next/dynamic';

const MapCanvas = dynamic(
  () => import('@/components/maps/MapCanvas').then((module) => module.MapCanvas),
  { ssr: false, loading: () => <div className="h-56 animate-pulse rounded-xl bg-slate-100" /> },
);

export default function WorkerAreaMap({ location }: { location: { lat: number; lng: number } }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 p-2">
      <MapCanvas
        center={[location.lat, location.lng]}
        zoom={13}
        markers={[{ id: 'worker-area', position: [location.lat, location.lng], label: 'Approximate GPS-verified worker area', color: '#16a34a' }]}
        className="h-56 w-full rounded-lg"
      />
      <p className="px-2 pt-2 text-xs text-slate-500">Approximate verified service area only. Exact home address and GPS coordinates remain private.</p>
    </div>
  );
}
