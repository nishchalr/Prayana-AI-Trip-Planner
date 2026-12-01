import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MonolithStop } from '../../types';
import { usePrayana } from '../../context/PrayanaContext';
import { LocateFixed, Navigation, RefreshCw, CheckCircle2 } from 'lucide-react';

interface LeafletRouteCanvasProps {
  routeStops: MonolithStop[];
  activeStopId: string | null;
  hoveredStopId: string | null;
  onSelectStop: (id: string | null) => void;
  onHoverStop: (id: string | null) => void;
  transitMode: 'Self-Drive' | 'Public Transport';
  destinationName: string;
}

interface OsrmSummary {
  distanceKm: number;
  durationMin: number;
  status: 'OSRM_LIVE' | 'STRAIGHT_LINE_FALLBACK' | 'FETCHING';
}

export const LeafletRouteCanvas: React.FC<LeafletRouteCanvasProps> = React.memo(({
  routeStops,
  activeStopId,
  hoveredStopId,
  onSelectStop,
  onHoverStop,
  transitMode,
  destinationName,
}) => {
  const { theme, autoRerouteFromLocation } = usePrayana();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastProcessedCoordsRef = useRef<{ lat: number; lng: number } | null>(null);

  const [isTrackingGps, setIsTrackingGps] = useState(false);
  const [autoRerouteEnabled, setAutoRerouteEnabled] = useState(true);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const [osrmSummary, setOsrmSummary] = useState<OsrmSummary>({
    distanceKm: 0,
    durationMin: 0,
    status: 'FETCHING',
  });

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const first = routeStops[0]?.coords || { lat: 15.335, lng: 76.46 };
    const map = L.map(containerRef.current, {
      center: [first.lat, first.lng],
      zoom: 13,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const tilePane = map.getPane('tilePane');
    if (tilePane) {
      tilePane.style.filter =
        theme === 'light'
          ? 'none'
          : 'grayscale(100%) invert(92%) contrast(108%) brightness(90%)';
    }

    routeLayerRef.current = L.layerGroup().addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    userLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      routeLayerRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  // Update Leaflet tile filter smoothly when Light/Dark theme toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const tilePane = map.getPane('tilePane');
    if (tilePane) {
      tilePane.style.filter =
        theme === 'light'
          ? 'none'
          : 'grayscale(100%) invert(92%) contrast(108%) brightness(90%)';
    }
  }, [theme]);

  // Real-time GPS tracking watchPosition (150m auto-visit + live auto-reroute)
  useEffect(() => {
    if (!isTrackingGps) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      userLayerRef.current?.clearLayers();
      setGpsStatusMsg(null);
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsStatusMsg('Geolocation is not supported in this browser.');
      setIsTrackingGps(false);
      return;
    }

    setGpsStatusMsg('Locating your GPS position...');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nextCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        setUserCoords(nextCoords);
        setGpsStatusMsg(
          `GPS active (±${Math.round(pos.coords.accuracy || 15)}m)`
        );

        const prev = lastProcessedCoordsRef.current;
        const movedEnough =
          !prev ||
          Math.abs(prev.lat - nextCoords.lat) > 0.00015 ||
          Math.abs(prev.lng - nextCoords.lng) > 0.00015;

        if (movedEnough) {
          lastProcessedCoordsRef.current = { lat: nextCoords.lat, lng: nextCoords.lng };
          const result = autoRerouteFromLocation(
            { lat: nextCoords.lat, lng: nextCoords.lng },
            autoRerouteEnabled
          );
          if (result.autoVisitedTitles.length > 0) {
            setGpsNotice(
              `Arrived near ${result.autoVisitedTitles[0]} — marked Visited!${
                result.nextStopTitle ? ` Next stop: ${result.nextStopTitle}` : ''
              }`
            );
          } else if (autoRerouteEnabled && result.nextStopTitle) {
            setGpsNotice(`Live GPS route active → Next: ${result.nextStopTitle}`);
          }
        }
      },
      (err) => {
        setGpsStatusMsg(
          err.code === 1
            ? 'Location permission denied. Enable location access to track live.'
            : 'Unable to acquire GPS signal.'
        );
        setIsTrackingGps(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isTrackingGps, autoRerouteEnabled]);

  // Render live user GPS marker on map
  useEffect(() => {
    const userGroup = userLayerRef.current;
    const map = mapRef.current;
    if (!userGroup || !map) return;
    userGroup.clearLayers();
    if (!isTrackingGps || !userCoords) return;

    L.circle([userCoords.lat, userCoords.lng], {
      radius: Math.max(25, Math.min(250, userCoords.accuracy || 40)),
      color: '#10B981',
      fillColor: '#10B981',
      fillOpacity: 0.14,
      weight: 1,
    }).addTo(userGroup);

    const pulseIcon = L.divIcon({
      className: 'prayana-live-gps-dot',
      iconSize: [18, 18],
      iconAnchor: [9, 9],
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:#10B981;border:3px solid #FFFFFF;box-shadow:0 0 12px rgba(16,185,129,0.85);"></div>`,
    });
    L.marker([userCoords.lat, userCoords.lng], { icon: pulseIcon })
      .bindTooltip('Your Live GPS Location', { direction: 'top' })
      .addTo(userGroup);
  }, [isTrackingGps, userCoords]);

  const mappableStops = routeStops.filter(
    (s): s is MonolithStop & { coords: { lat: number; lng: number } } =>
      Boolean(s.coords && typeof s.coords.lat === 'number' && typeof s.coords.lng === 'number')
  );

  const activeOsrmWaypoints: Array<{ lat: number; lng: number }> = (() => {
    const unvisited = mappableStops
      .filter(s => s.visitStatus !== 'VISITED' && s.visitStatus !== 'SKIPPED')
      .map(s => s.coords);
    if (isTrackingGps && userCoords && unvisited.length > 0) {
      return [{ lat: userCoords.lat, lng: userCoords.lng }, ...unvisited];
    }
    return mappableStops.map(s => s.coords);
  })();

  const coordsSignature = activeOsrmWaypoints
    .map(c => `${c.lat.toFixed(4)},${c.lng.toFixed(4)}`)
    .join('|');

  useEffect(() => {
    const map = mapRef.current;
    const routeGroup = routeLayerRef.current;
    if (!map || !routeGroup) return;

    routeGroup.clearLayers();
    if (activeOsrmWaypoints.length < 2) {
      setOsrmSummary({ distanceKm: 0, durationMin: 0, status: 'STRAIGHT_LINE_FALLBACK' });
      return;
    }

    const latLngs: [number, number][] = activeOsrmWaypoints.map(c => [c.lat, c.lng]);
    let cancelled = false;

    const drawStraightFallback = () => {
      routeGroup.clearLayers();
      L.polyline(latLngs, {
        color: '#A19F98',
        weight: 2,
        dashArray: '6 6',
        opacity: 0.75,
      }).addTo(routeGroup);

      const totalDist = mappableStops.slice(1).reduce((acc, s) => acc + (s.distanceKm || 1.2), 0);
      setOsrmSummary({
        distanceKm: Number(totalDist.toFixed(2)),
        durationMin: Math.max(5, Math.round((totalDist / (transitMode === 'Self-Drive' ? 28 : 16)) * 60)),
        status: 'STRAIGHT_LINE_FALLBACK',
      });
    };

    const fetchOsrmRoute = async () => {
      setOsrmSummary(prev => ({ ...prev, status: 'FETCHING' }));
      const coordParam = activeOsrmWaypoints.map(c => `${c.lng},${c.lat}`).join(';');
      const profile = transitMode === 'Self-Drive' ? 'driving' : 'foot';
      const url = `https://router.project-osrm.org/route/v1/${profile}/${coordParam}?overview=full&geometries=geojson`;

      try {
        let resp = await fetch(url);
        if (!resp.ok && profile === 'foot') {
          resp = await fetch(
            `https://router.project-osrm.org/route/v1/driving/${coordParam}?overview=full&geometries=geojson`
          );
        }
        if (!resp.ok) throw new Error(`OSRM HTTP ${resp.status}`);
        const data = await resp.json();
        if (cancelled) return;

        const route = data?.routes?.[0];
        if (!route?.geometry?.coordinates?.length) {
          throw new Error('No route geometry');
        }

        const polyPoints: [number, number][] = route.geometry.coordinates.map(
          (c: [number, number]) => [c[1], c[0]]
        );

        routeGroup.clearLayers();
        L.polyline(polyPoints, {
          color: isTrackingGps && userCoords ? '#10B981' : theme === 'light' ? '#111111' : '#F2F0EB',
          weight: 3.5,
          opacity: 0.9,
        }).addTo(routeGroup);

        setOsrmSummary({
          distanceKm: Number((route.distance / 1000).toFixed(2)),
          durationMin: Math.max(1, Math.round(route.duration / 60)),
          status: 'OSRM_LIVE',
        });
      } catch {
        if (!cancelled) {
          drawStraightFallback();
        }
      }
    };

    void fetchOsrmRoute();

    const bounds = L.latLngBounds(latLngs);
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }

    return () => {
      cancelled = true;
    };
  }, [coordsSignature, transitMode, theme, isTrackingGps]);

  // Render interactive stop markers synchronized with activeStopId, hoveredStopId & visitStatus
  useEffect(() => {
    const markerGroup = layerGroupRef.current;
    if (!markerGroup) return;
    markerGroup.clearLayers();

    mappableStops.forEach((stop, idx) => {
      const isSelected = activeStopId === stop.id;
      const isHovered = hoveredStopId === stop.id;
      const isVisited = stop.visitStatus === 'VISITED';
      const isSkipped = stop.visitStatus === 'SKIPPED';
      const borderColor = isVisited
        ? '#10B981'
        : isSkipped
        ? '#6B7280'
        : stop.effortRating === 'ELEVATED'
        ? '#DC2626'
        : stop.effortRating === 'MODERATE'
        ? '#F59E0B'
        : '#10B981';

      const bg = isVisited ? '#047857' : isSelected ? '#F2F0EB' : '#0E0E0E';
      const fg = isVisited ? '#FFFFFF' : isSelected ? '#0E0E0E' : '#F2F0EB';
      const size = isSelected || isHovered ? 28 : 24;

      const icon = L.divIcon({
        className: 'prayana-leaflet-pin',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:${fg};opacity:${
          isSkipped ? '0.45' : '1'
        };border:2px solid ${
          isSelected || isHovered ? '#FFFFFF' : borderColor
        };display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-size:10px;font-weight:700;box-shadow:0 0 ${
          isSelected || isHovered ? '12px' : '4px'
        } rgba(242,240,235,0.45);cursor:pointer;">${isVisited ? '✓' : idx + 1}</div>`,
      });

      const marker = L.marker([stop.coords.lat, stop.coords.lng], { icon });
      marker.bindTooltip(
        `<div style="font-family:'JetBrains Mono',monospace;font-size:10px;background:#111;color:#F2F0EB;padding:4px 6px;border:1px solid rgba(242,240,235,0.2);"><strong>0${idx + 1} · ${stop.title}${
          isVisited ? ' (VISITED)' : isSkipped ? ' (SKIPPED)' : ''
        }</strong><br/>${stop.optimalTime} · ${stop.effortRating}</div>`,
        { direction: 'top', opacity: 0.96 }
      );

      marker.on('click', () => {
        onSelectStop(isSelected ? null : stop.id);
      });
      marker.on('mouseover', () => {
        onHoverStop(stop.id);
      });
      marker.on('mouseout', () => {
        onHoverStop(null);
      });

      marker.addTo(markerGroup);
    });
  }, [routeStops, activeStopId, hoveredStopId, onSelectStop, onHoverStop]);

  const nextUnvisitedStop = mappableStops.find(
    s => s.visitStatus !== 'VISITED' && s.visitStatus !== 'SKIPPED'
  );

  return (
    <div className="relative w-full h-[380px] bg-[#0E0E0E] border border-[rgba(242,240,235,0.12)] flex flex-col justify-between overflow-hidden">
      {/* Top Floating Corridor Telemetry + Live GPS Tracking Toggle */}
      <div className="relative z-[500] flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0E0E0E]/95 border-b border-[rgba(242,240,235,0.1)] text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-ink-primary font-semibold truncate">
            {theme === 'light' ? 'STREET MAP' : 'STREET MAP NOIR'} // {destinationName.toUpperCase()}
          </span>
          <span className="text-ink-secondary">
            {osrmSummary.distanceKm} KM · {osrmSummary.durationMin} MIN
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsTrackingGps(prev => !prev)}
            className={`px-2 py-1 border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              isTrackingGps
                ? 'border-semantic-nominal bg-semantic-nominal/20 text-semantic-nominal'
                : 'border-[rgba(242,240,235,0.22)] bg-[#1A1A1A] text-ink-primary hover:border-ink-primary'
            }`}
          >
            <LocateFixed className={`w-3 h-3 ${isTrackingGps ? 'animate-pulse' : ''}`} />
            <span>{isTrackingGps ? 'GPS TRACKING ON' : '[ TRACK MY LOCATION ]'}</span>
          </button>

          {isTrackingGps && userCoords && (
            <button
              type="button"
              onClick={() => {
                const res = autoRerouteFromLocation(
                  { lat: userCoords.lat, lng: userCoords.lng },
                  true
                );
                if (res.nextStopTitle) {
                  setGpsNotice(`Rerouted from your GPS to ${res.nextStopTitle}`);
                }
              }}
              className="px-2 py-1 border border-ink-primary bg-ink-primary text-canvas text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              title="Reorder remaining stops from your live GPS location"
            >
              <RefreshCw className="w-3 h-3" />
              <span>REROUTE</span>
            </button>
          )}

          {nextUnvisitedStop?.coords && (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${nextUnvisitedStop.coords.lat},${nextUnvisitedStop.coords.lng}`}
              target="_blank"
              rel="noreferrer"
              className="px-2 py-1 border border-[rgba(242,240,235,0.22)] bg-[#1A1A1A] text-ink-primary hover:border-ink-primary text-[10px] font-bold flex items-center gap-1"
            >
              <Navigation className="w-3 h-3" />
              <span>NEXT STOP</span>
            </a>
          )}
        </div>
      </div>

      {/* Live GPS Auto-Visit / Reroute Banner */}
      {(gpsStatusMsg || gpsNotice) && (
        <div className="relative z-[500] px-3 py-1.5 bg-[#122019] border-b border-semantic-nominal/40 text-[10px] font-mono text-semantic-nominal flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>{gpsNotice || gpsStatusMsg}</span>
          </span>
          {isTrackingGps && (
            <button
              type="button"
              onClick={() => setAutoRerouteEnabled(v => !v)}
              className="underline cursor-pointer text-[10px]"
            >
              Auto-reroute: {autoRerouteEnabled ? 'ON' : 'OFF'}
            </button>
          )}
        </div>
      )}

      {/* Real Leaflet Container */}
      <div ref={containerRef} data-lenis-prevent className="w-full flex-1 z-10 bg-[var(--bg-canvas)]" />

      {/* Bottom Interactive Legend */}
      <div className="relative z-[500] flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[var(--bg-surface)] border-t border-[var(--hairline)] text-[10px] sm:text-[11px] font-mono text-ink-muted">
        <span>
          {osrmSummary.status === 'OSRM_LIVE'
            ? 'LIVE ROAD ROUTE ACTIVE'
            : osrmSummary.status === 'FETCHING'
            ? 'UPDATING MAP ROUTE...'
            : 'POINT-TO-POINT ROUTE'} · AUTO-VISITS WITHIN 150M WHEN GPS IS ON
        </span>
        <span className="text-ink-secondary">{routeStops.length} STOPS</span>
      </div>
    </div>
  );
});

LeafletRouteCanvas.displayName = 'LeafletRouteCanvas';
