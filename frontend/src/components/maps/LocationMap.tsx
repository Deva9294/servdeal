'use client';

import { MapCanvas } from '@/components/maps/MapCanvas';

export default function LocationMap({ position }: { position: [number, number] }) {
  return (
    <MapCanvas
      center={position}
      zoom={13}
      markers={[{ id: 'current-location', position, label: 'Your current location' }]}
      className="h-64 w-full"
    />
  );
}
