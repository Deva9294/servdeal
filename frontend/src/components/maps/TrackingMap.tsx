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
  locationFresh?: boolean;
};

type RoadRoute = { positions: [number, number][]; distanceKm: number; durationMinutes: number };

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      map.invalidateSize();
      if (points.length > 1) map.fitBounds(points, { padding: [44, 44], maxZoom: 16 });
      else if (points.length === 1) map.setView(points[0], 15);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [map, points]);
  return null;
}

const escapeAttribute = (value: string) => value.replace(/[&<>"']/g, (char) => {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return entities[char] || char;
});

function providerAvatarIcon(profilePicture?: string | null, providerName?: string | null, arrived = false) {
  const safeName = escapeAttribute(providerName || 'Provider');
  const safeImage = /^https:\/\//i.test(profilePicture || '') ? escapeAttribute(profilePicture as string) : '';
  const fallback = escapeAttribute((providerName || 'P').trim().charAt(0).toUpperCase() || 'P');
  const content = safeImage ? `<img src="${safeImage}" alt="${safeName}" />` : `<span class="sd-provider-avatar-fallback">${fallback}</span>`;
  return divIcon({
    className: 'sd-provider-div-icon',
    html: `<div class="sd-provider-marker ${arrived ? 'is-arrived' : 'is-moving'}"><span class="sd-provider-pulse"></span><span class="sd-provider-avatar">${content}</span><span class="sd-provider-bike" aria-label="Provider travelling">🏍</span></div>`,
    iconSize: [62, 62],
    iconAnchor: [31, 31],
    popupAnchor: [0, -29],
  });
}

function formatDistance(km: number) {
  const meters = Math.max(0, Math.round(km * 1000));
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(2)} km`;
}

function distanceBetween(a: [number, number], b: [number, number]) {
  const toRad = (value: number) => value * Math.PI / 180;
  const earthRadius = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(h));
}

export function TrackingMap({
  center,
  providerPosition,
  providerProfilePicture,
  providerName,
  height = '400px',
  etaMinutes,
  status,
  locationFresh = true,
}: Props) {
  const [route, setRoute] = useState<RoadRoute | null>(null);
  const [routeUnavailable, setRouteUnavailable] = useState(false);
  const [animatedProviderPosition, setAnimatedProviderPosition] = useState<[number, number] | undefined>(providerPosition);
  // Quantize GPS updates so tiny location jitter does not repeatedly cancel OSRM requests.
  const routeKey = providerPosition
    ? [...providerPosition, ...center].map((value) => Number(value).toFixed(4)).join(':')
    : '';

  // Smoothly interpolate each fresh GPS fix instead of making the vehicle icon jump.
  useEffect(() => {
    if (!providerPosition || !providerPosition.every(Number.isFinite)) {
      setAnimatedProviderPosition(undefined);
      return;
    }
    let frame = 0;
    let startTime = 0;
    const from = animatedProviderPosition || providerPosition;
    const to = providerPosition;
    const duration = 1400;
    if (from[0] === to[0] && from[1] === to[1]) return;
    const animate = (now: number) => {
      if (!startTime) startTime = now;
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedProviderPosition([
        from[0] + (to[0] - from[0]) * eased,
        from[1] + (to[1] - from[1]) * eased,
      ]);
      if (progress < 1) frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
    // animatedProviderPosition is intentionally the animation's starting point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerPosition?.[0], providerPosition?.[1]]);

  useEffect(() => {
    if (!providerPosition || !providerPosition.every(Number.isFinite) || !center.every(Number.isFinite)) {
      setRoute(null);
      setRouteUnavailable(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    // Debounce moving GPS fixes and keep the last valid road route visible while refreshing.
    const timer = window.setTimeout(() => {
      const url = `https://router.project-osrm.org/route/v1/driving/${providerPosition[1]},${providerPosition[0]};${center[1]},${center[0]}?overview=full&geometries=geojson&steps=false`;
      fetch(url, { signal: controller.signal, cache: 'no-store' })
        .then((response) => {
          if (!response.ok) throw new Error('Route service unavailable');
          return response.json();
        })
        .then((data) => {
          const best = data?.routes?.[0];
          const coords = best?.geometry?.coordinates;
          if (!best || !Array.isArray(coords) || coords.length < 2) throw new Error('No road route');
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
          if (!cancelled && !controller.signal.aborted) setRouteUnavailable(true);
        });
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [routeKey]);

  const isArrived = status === 'arrived';
  const markerPosition = animatedProviderPosition || (isArrived ? center : undefined);
  const markerIcon = useMemo(
    () => providerAvatarIcon(providerProfilePicture, providerName, isArrived),
    [providerProfilePicture, providerName, isArrived]
  );
  const points = useMemo(
    () => providerPosition ? [center, providerPosition] : [center],
    [center, providerPosition]
  );
  const fitPoints = route?.positions?.length ? route.positions : points;
  const roadDistance = route ? formatDistance(route.distanceKm) : null;
  const directDistance = providerPosition ? formatDistance(distanceBetween(providerPosition, center)) : null;
  const etaLabel = isArrived ? 'Arrived' : route ? `${route.durationMinutes} min`
    : providerPosition && etaMinutes != null ? `Approx. ${etaMinutes} min` : 'Waiting for provider GPS';

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" style={{ height }}>
      <div className="relative h-[calc(100%-76px)] min-h-[250px]">
        <MapContainer center={center} zoom={14} scrollWheelZoom className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds points={fitPoints} />
          <CircleMarker center={center} radius={10} pathOptions={{ color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }}>
            <Popup>Customer location</Popup>
          </CircleMarker>
          {providerPosition && (
            <Polyline
              positions={route?.positions || [providerPosition, center]}
              pathOptions={{ color: '#ff7a00', weight: 6, opacity: 0.92, lineCap: 'round', lineJoin: 'round', ...(route ? {} : { dashArray: '9 9' }) }}
            />
          )}
          {markerPosition && (
            <Marker position={markerPosition} icon={markerIcon}>
              <Popup>{isArrived ? 'Provider Arrived' : `${providerName || 'Provider'} · Live location`}</Popup>
            </Marker>
          )}
        </MapContainer>
        <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-xl bg-white/95 px-3 py-2 shadow-lg backdrop-blur">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{locationFresh ? 'Live tracking' : 'Last known location'}</p>
          <p className="text-sm font-extrabold text-slate-900">{isArrived ? 'Provider arrived' : providerPosition ? (locationFresh ? 'Provider on the way' : 'Route from last GPS fix') : 'Finding provider'}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 bg-white px-1 py-3 text-center">
        <div className="px-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Road distance</p>
          <p className="mt-1 text-sm font-extrabold text-slate-900">{roadDistance || (directDistance ? `~${directDistance}` : '—')}</p>
        </div>
        <div className="px-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">ETA</p>
          <p className="mt-1 text-sm font-extrabold text-slate-900">{etaLabel}</p>
        </div>
        <div className="px-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Direct gap</p>
          <p className="mt-1 text-sm font-extrabold text-slate-900">{directDistance || '—'}</p>
        </div>
      </div>
      {!locationFresh && providerPosition && <p className="bg-amber-50 px-3 py-2 text-[11px] text-amber-800">Provider GPS is not updating right now. Showing the last received location and its route; this is not a live position.</p>}
      {routeUnavailable && providerPosition && <p className="bg-amber-50 px-3 py-2 text-[11px] text-amber-800">Road route service unavailable. Dashed line and direct distance are shown; ETA is approximate.</p>}
      {isArrived && <p className="bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">✓ Provider has confirmed arrival. Live journey tracking is complete.</p>}
    </div>
  );
}
