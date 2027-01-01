'use client';

import { useEffect, type ComponentType } from 'react';
import 'leaflet/dist/leaflet.css';
import { Circle, CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';

export type MapProviderName = 'leaflet' | 'maplibre' | 'google';
export type MapPosition = [number, number];

export type MapCanvasMarker = {
  id: string;
  position: MapPosition;
  label?: string;
  color?: string;
};

export type MapCanvasProps = {
  center: MapPosition;
  zoom?: number;
  markers?: MapCanvasMarker[];
  path?: MapPosition[];
  radiusMeters?: number;
  radiusColor?: string;
  onMapClick?: (position: MapPosition) => void;
  className?: string;
  scrollWheelZoom?: boolean;
};

export type MapProviderAdapter = ComponentType<MapCanvasProps>;

/**
 * Provider registry keeps map consumers independent from a specific SDK.
 * Leaflet is the current zero-key default; MapLibre and Google adapters can
 * be registered later without changing the screens that consume MapCanvas.
 */
const providerAdapters: Partial<Record<MapProviderName, MapProviderAdapter>> = {};

export function registerMapProvider(provider: MapProviderName, adapter: MapProviderAdapter) {
  providerAdapters[provider] = adapter;
}

function MapRecenter({ center, zoom }: { center: MapPosition; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom, { animate: true });
  }, [center, map, zoom]);
  return null;
}

function MapClickHandler({ onMapClick }: { onMapClick?: MapCanvasProps['onMapClick'] }) {
  useMapEvents({
    click(event) {
      onMapClick?.([event.latlng.lat, event.latlng.lng]);
    },
  });
  return null;
}

function LeafletMapProvider({
  center,
  zoom = 13,
  markers = [],
  path,
  radiusMeters,
  radiusColor = '#ff7a00',
  onMapClick,
  className = 'h-64 w-full',
  scrollWheelZoom = false,
}: MapCanvasProps) {
  return (
    <MapContainer center={center} zoom={zoom} scrollWheelZoom={scrollWheelZoom} className={className}>
      <MapRecenter center={center} zoom={zoom} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapClickHandler onMapClick={onMapClick} />
      {radiusMeters ? <Circle center={center} radius={radiusMeters} pathOptions={{ color: radiusColor, fillOpacity: 0.04, weight: 1 }} /> : null}
      {path && path.length > 1 ? <Polyline positions={path} pathOptions={{ color: '#ff7a00', weight: 5, opacity: 0.9 }} /> : null}
      {markers.map((marker) => (
        <CircleMarker
          key={marker.id}
          center={marker.position}
          radius={9}
          pathOptions={{ color: '#ffffff', weight: 3, fillColor: marker.color || '#ff7a00', fillOpacity: 1 }}
        >
          {marker.label ? <Popup>{marker.label}</Popup> : null}
        </CircleMarker>
      ))}
    </MapContainer>
  );
}

providerAdapters.leaflet = LeafletMapProvider;

export function MapCanvas({ provider = 'leaflet', ...props }: MapCanvasProps & { provider?: MapProviderName }) {
  const Adapter = providerAdapters[provider];
  if (!Adapter) {
    return (
      <div role="status" className="flex min-h-48 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-600">
        The selected map provider is not configured yet. Choose Leaflet or register the provider adapter.
      </div>
    );
  }
  return <Adapter {...props} />;
}
