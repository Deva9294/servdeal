'use client';

import { MapCanvas, type MapCanvasMarker } from '@/components/maps/MapCanvas';

type MapPoint = { id: string; label: string; lat: number; lng: number; meta?: string };

export function NearbyMap({
  points,
  center,
  zoom = 12,
}: {
  points: MapPoint[];
  center?: [number, number];
  zoom?: number;
}) {
  const mapCenter = center ?? (points.length ? [points[0].lat, points[0].lng] as [number, number] : null);
  if (!mapCenter) {
    return <div className="flex h-72 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-500">Allow location access to show nearby workers.</div>;
  }

  const markers: MapCanvasMarker[] = [
    { id: 'service-location', position: mapCenter, label: 'Your service location', color: '#2563eb' },
    ...points.map((point) => ({
      id: point.id,
      position: [point.lat, point.lng] as [number, number],
      label: point.meta ? `${point.label} · ${point.meta}` : point.label,
      color: '#f97316',
    })),
  ];

  return (
    <div className="h-72 overflow-hidden rounded-xl border border-slate-200">
      <MapCanvas
        center={mapCenter}
        zoom={zoom}
        markers={markers}
        radiusMeters={20000}
        radiusColor="#2563eb"
        scrollWheelZoom
        className="h-full w-full"
      />
    </div>
  );
}
