'use client';

import { MapContainer, TileLayer, CircleMarker, Popup, Polyline, useMap } from 'react-leaflet';
import { useEffect } from 'react';

type Props = {
  center: [number, number];
  providerPosition?: [number, number];
  height?: string;
  etaMinutes?: number | null;
  status?: string;
};

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [36, 36], maxZoom: 15 });
    else if (points.length === 1) map.setView(points[0], 15);
  }, [map, points]);
  return null;
}

export function TrackingMap({ center, providerPosition, height = '400px', etaMinutes, status }: Props) {
  const points = providerPosition ? [center, providerPosition] : [center];
  return (
    <div style={{ height }} className="overflow-hidden rounded-xl border border-slate-200">
      <MapContainer center={center} zoom={14} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />
        <CircleMarker center={center} radius={10} pathOptions={{ color: '#2563eb', fillColor: '#2563eb', fillOpacity: 1 }}>
          <Popup>Customer service location</Popup>
        </CircleMarker>
        {providerPosition && (
          <>
            <Polyline positions={[providerPosition, center]} pathOptions={{ color: '#f97316', weight: 4, dashArray: '8 8' }} />
            <CircleMarker center={providerPosition} radius={10} pathOptions={{ color: '#16a34a', fillColor: '#16a34a', fillOpacity: 1 }}>
              <Popup>Service provider live location</Popup>
            </CircleMarker>
          </>
        )}
      </MapContainer>
      <div className="flex items-center justify-between bg-white px-3 py-2 text-xs text-slate-600">
        <span>{status?.replaceAll('_', ' ') || 'Booking'} · OpenStreetMap</span>
        <span>{providerPosition ? (etaMinutes != null ? `Approx. ${etaMinutes} min away` : 'Provider location active') : 'Waiting for provider GPS'}</span>
      </div>
    </div>
  );
}
