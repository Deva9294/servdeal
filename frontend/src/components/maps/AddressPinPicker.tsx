'use client';

import { useEffect } from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

type Position = [number, number];

function ClickToChoose({ onChange }: { onChange: (position: Position) => void }) {
  useMapEvents({
    click(event) {
      onChange([event.latlng.lat, event.latlng.lng]);
    },
  });
  return null;
}

function Recenter({ position }: { position: Position }) {
  const map = useMap();
  useEffect(() => {
    map.setView(position, Math.max(map.getZoom(), 15), { animate: true });
  }, [map, position]);
  return null;
}

export default function AddressPinPicker({
  position,
  onChange,
}: {
  position: Position;
  onChange: (position: Position) => void;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200">
      <MapContainer center={position} zoom={15} scrollWheelZoom className="h-64 w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter position={position} />
        <ClickToChoose onChange={onChange} />
        <CircleMarker
          center={position}
          radius={11}
          pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#ff7a00', fillOpacity: 1 }}
        />
      </MapContainer>
      <p className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        Tap the map to move your service pin to the exact entrance or building.
      </p>
    </div>
  );
}
