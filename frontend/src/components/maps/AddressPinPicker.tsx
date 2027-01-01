'use client';

import { MapCanvas, type MapPosition } from '@/components/maps/MapCanvas';

export default function AddressPinPicker({
  position,
  onChange,
}: {
  position: MapPosition;
  onChange: (position: MapPosition) => void;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200">
      <MapCanvas
        center={position}
        zoom={15}
        markers={[{ id: 'service-address', position, label: 'Selected service location' }]}
        onMapClick={onChange}
        scrollWheelZoom
        className="h-64 w-full"
      />
      <p className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        Tap the map to move your service pin to the exact entrance or building.
      </p>
    </div>
  );
}
