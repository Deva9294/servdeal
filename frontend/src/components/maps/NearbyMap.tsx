'use client';

import { MapContainer, TileLayer, CircleMarker, Circle, Popup } from 'react-leaflet';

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

  return (
    <div className="h-72 overflow-hidden rounded-xl border border-slate-200">
      <MapContainer center={mapCenter} zoom={zoom} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Circle center={mapCenter} radius={20000} pathOptions={{ color: '#2563eb', fillOpacity: 0.035, weight: 1 }} />
        <CircleMarker center={mapCenter} radius={9} pathOptions={{ color: '#2563eb', fillColor: '#2563eb', fillOpacity: 1 }}>
          <Popup>Your service location</Popup>
        </CircleMarker>
        {points.map((point) => (
          <CircleMarker key={point.id} center={[point.lat, point.lng]} radius={8} pathOptions={{ color: '#f97316', fillColor: '#f97316', fillOpacity: 1 }}>
            <Popup>
              <p className="font-semibold">{point.label}</p>
              {point.meta ? <p className="text-xs text-slate-600">{point.meta}</p> : null}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
