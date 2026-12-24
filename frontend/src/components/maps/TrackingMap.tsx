'use client';

import { MapContainer, TileLayer, CircleMarker, Popup, Polyline, Marker, useMap } from 'react-leaflet';
import { divIcon } from 'leaflet';
import { useEffect, useMemo, useState } from 'react';

type Props = {
  center: [number, number];
  providerPosition?: [number, number];
  providerProfilePicture?: string | null;
  providerName?: string | null;
  height?: string;
  etaMinutes?: number | null;
  status?: string;
};

type RoadRoute = { positions: [number, number][]; distanceKm: number; durationMinutes: number };

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [36, 36], maxZoom: 15 });
    else if (points.length === 1) map.setView(points[0], 15);
  }, [map, points]);
  return null;
}

const escapeAttribute = (value: string) => value.replace(/[&<>"']/g, (char) => {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return entities[char] || char;
});

function providerAvatarIcon(profilePicture?: string | null, providerName?: string | null, arrived = false) {
  const safeName = escapeAttribute(providerName || 'Provider');
  const safeImage = /^https:\/\//i.test(profilePicture || '') ? escapeAttribute(profilePicture as string) : '';
  const fallback = escapeAttribute((providerName || 'P').trim().charAt(0).toUpperCase() || 'P');
  const content = safeImage
    ? `<img src="${safeImage}" alt="${safeName}" />`
    : `<span class="sd-provider-avatar-fallback">${fallback}</span>`;
  return divIcon({
    className: 'sd-provider-div-icon',
    html: `<div class="sd-provider-marker ${arrived ? 'is-arrived' : 'is-moving'}"><span class="sd-provider-pulse"></span><span class="sd-provider-avatar">${content}</span></div>`,
    iconSize: [54, 54],
    iconAnchor: [27, 27],
    popupAnchor: [0, -25],
  });
}

export function TrackingMap({
  center,
  providerPosition,
  providerProfilePicture,
  providerName,
  height = '400px',
  etaMinutes,
  status,
}: Props) {
  const [route, setRoute] = useState<RoadRoute | null>(null);
  const [routeUnavailable, setRouteUnavailable] = useState(false);
  const routeKey = providerPosition ? providerPosition.join(',') + ':' + center.join(',') : '';

  useEffect(() => {
    let cancelled = false;
    if (!providerPosition || !providerPosition.every(Number.isFinite) || !center.every(Number.isFinite)) {
      setRoute(null);
      setRouteUnavailable(false);
      return;
    }
    const controller = new AbortController();
    const url = `https://router.project-osrm.org/route/v1/driving/${providerPosition[1]},${providerPosition[0]};${center[1]},${center[0]}?overview=full&geometries=geojson&steps=false`;
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Route service unavailable');
        return response.json();
      })
      .then((data) => {
        const best = data?.routes?.[0];
        const coords = best?.geometry?.coordinates;
        if (!best || !Array.isArray(coords) || !coords.length) throw new Error('No route');
        if (!cancelled) {
          setRoute({
            positions: coords.map((point: [number, number]) => [point[1], point[0]] as [number, number]),
            distanceKm: Number(best.distance) / 1000,
            durationMinutes: Math.max(1, Math.ceil(Number(best.duration) / 60)),
          });
          setRouteUnavailable(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRoute(null);
          setRouteUnavailable(true);
        }
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [routeKey, center[0], center[1], providerPosition?.[0], providerPosition?.[1]]);

  const isArrived = status === 'arrived';
  const markerPosition = providerPosition || (isArrived ? center : undefined);
  const markerIcon = useMemo(
    () => providerAvatarIcon(providerProfilePicture, providerName, isArrived),
    [providerProfilePicture, providerName, isArrived]
  );
  const points = useMemo(
    () => providerPosition ? [center, providerPosition] : [center],
    [center, providerPosition]
  );
  const distanceLabel = route ? `${route.distanceKm.toFixed(1)} km` : providerPosition ? 'Calculating road distance…' : '—';
  const etaLabel = isArrived
    ? 'Arrived'
    : route ? `${route.durationMinutes} min`
      : providerPosition && etaMinutes != null ? `Approx. ${etaMinutes} min`
        : 'Waiting for provider GPS';

  return (
    <div style={{ height }} className="overflow-hidden rounded-xl border border-slate-200">
      <MapContainer center={center} zoom={14} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds points={points} />
        <CircleMarker center={center} radius={9} pathOptions={{ color: '#2563eb', fillColor: '#2563eb', fillOpacity: 1 }}>
          <Popup>Customer service location</Popup>
        </CircleMarker>
        {providerPosition && (
          <>
            {route ? (
              <Polyline positions={route.positions} pathOptions={{ color: '#f97316', weight: 5 }} />
            ) : (
              <Polyline positions={[providerPosition, center]} pathOptions={{ color: '#f97316', weight: 3, dashArray: '8 8' }} />
            )}
          </>
        )}
        {markerPosition && (
          <Marker position={markerPosition} icon={markerIcon}>
            <Popup>{isArrived ? 'Provider Arrived' : `${providerName || 'Provider'} · Live GPS location`}</Popup>
          </Marker>
        )}
      </MapContainer>
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 text-xs text-slate-600">
        <span className={isArrived ? 'font-bold text-emerald-700' : ''}>{isArrived ? '✓ Provider Arrived' : status?.replaceAll('_', ' ') || 'Booking'} · OpenStreetMap</span>
        <span className="flex gap-3 font-semibold">
          <span>Distance: {distanceLabel}</span>
          <span>ETA: {etaLabel}</span>
        </span>
      </div>
      {routeUnavailable && providerPosition && <p className="bg-amber-50 px-3 py-1 text-[11px] text-amber-800">Road route unavailable; showing direct map connection. ETA is approximate.</p>}
      {route && <p className="bg-white px-3 pb-2 text-[11px] text-slate-500">Road route estimate · Traffic conditions may change actual arrival time.</p>}
      {isArrived && <p className="bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">Provider has confirmed arrival. The avatar is pinned at the customer location; live movement has stopped.</p>}
    </div>
  );
}
