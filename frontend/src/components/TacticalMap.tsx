import React, { useEffect, useMemo, useRef } from 'react';
import { GoogleMap, Marker, Polyline, useJsApiLoader } from '@react-google-maps/api';
import L from 'leaflet';
import { Crosshair, Minus, Plus } from 'lucide-react';
import { DARK_TACTICAL_MAP_STYLE, MAP_DEFAULT_CENTER } from '../constants/mapStyles';
import type { AmbulanceUnit, HospitalFacility, LatLng, TrafficJunction } from '../types/emergency';

export interface TacticalMapProps {
  center?: LatLng;
  zoom?: number;
  routePolylines?: {
    path: LatLng[];
    color: string;
    glow?: boolean;
    dashed?: boolean;
  }[];
  accidentLocation?: LatLng | null;
  userLocation?: LatLng | null;
  ambulances?: AmbulanceUnit[];
  junctions?: TrafficJunction[];
  hospital?: HospitalFacility | null;
  hospitals?: HospitalFacility[];
  myDriverId?: string | null;
  showCorridorBadge?: boolean;
  className?: string;
}

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
const TOMTOM_API_KEY = import.meta.env.VITE_TOMTOM_API_KEY as string | undefined;

const GoogleMapLayer: React.FC<TacticalMapProps & { apiKey: string }> = ({
  apiKey,
  center = MAP_DEFAULT_CENTER,
  zoom = 14,
  routePolylines = [],
  accidentLocation,
  userLocation,
  ambulances = [],
  junctions = [],
  hospital,
  className = 'w-full h-full',
}) => {
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'rescueway-google-map',
    googleMapsApiKey: apiKey,
  });

  const mapOptions = useMemo<google.maps.MapOptions>(
    () => ({
      styles: DARK_TACTICAL_MAP_STYLE,
      disableDefaultUI: true,
      zoomControl: false,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      backgroundColor: '#0D131F',
    }),
    []
  );

  if (loadError || !isLoaded) {
    return (
      <LiveLeafletDarkMap
        center={center}
        zoom={zoom}
        routePolylines={routePolylines}
        accidentLocation={accidentLocation}
        userLocation={userLocation}
        ambulances={ambulances}
        junctions={junctions}
        hospital={hospital}
        className={className}
      />
    );
  }

  return (
    <div className={className}>
      <GoogleMap
        mapContainerStyle={{ width: '100%', height: '100%' }}
        center={center}
        zoom={zoom}
        options={mapOptions}
      >
        {routePolylines.map((poly, i) => (
          <Polyline
            key={i}
            path={poly.path}
            options={{
              strokeColor: poly.color,
              strokeOpacity: 0.92,
              strokeWeight: poly.glow ? 6 : 4,
            }}
          />
        ))}
        {accidentLocation && (
          <Marker
            position={accidentLocation}
            title="Accident Site"
            label={{ text: '!', color: '#FFFFFF', fontWeight: 'bold' }}
          />
        )}
        {userLocation && <Marker position={userLocation} title="Your Location" />}
        {ambulances.map((amb) => (
          <Marker
            key={amb.id}
            position={amb.location}
            title={`${amb.callsign} (${amb.driverName})`}
            label={{ text: amb.callsign, color: '#F97316', fontSize: '10px' }}
          />
        ))}
        {junctions.map((j) => (
          <Marker key={j.id} position={j.location} title={`${j.name}: ${j.status}`} />
        ))}
        {hospital && <Marker position={hospital.location} title={hospital.name} />}
      </GoogleMap>
    </div>
  );
};

const LiveLeafletDarkMap: React.FC<TacticalMapProps> = ({
  center = MAP_DEFAULT_CENTER,
  zoom = 14,
  routePolylines = [],
  accidentLocation,
  userLocation,
  ambulances = [],
  junctions = [],
  hospital,
  hospitals = [],
  myDriverId = null,
  showCorridorBadge = false,
  className = 'w-full h-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasCenteredInitialRef = useRef<boolean>(false);
  const lastRouteKeyRef = useRef<string>('');

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: false,
      attributionControl: false,
    });

    if (TOMTOM_API_KEY && TOMTOM_API_KEY.trim().length > 0) {
      const key = encodeURIComponent(TOMTOM_API_KEY.trim());
      // TomTom Night base map (roads, buildings, hospitals)
      L.tileLayer(`https://{s}.api.tomtom.com/map/1/tile/basic/night/{z}/{x}/{y}.png?key=${key}`, {
        subdomains: 'abcd',
        maxZoom: 20,
      }).addTo(map);

      // TomTom Live Traffic Flow overlay (green/amber/red congestion)
      L.tileLayer(
        `https://{s}.api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${key}`,
        {
          subdomains: 'abcd',
          maxZoom: 20,
          opacity: 0.85,
        }
      ).addTo(map);
    } else {
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 19,
      }).addTo(map);
    }

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Center once when real GPS or initial center changes from default, without overriding manual zoom/pan
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!hasCenteredInitialRef.current && (center.lat !== MAP_DEFAULT_CENTER.lat || center.lng !== MAP_DEFAULT_CENTER.lng)) {
      hasCenteredInitialRef.current = true;
      map.setView([center.lat, center.lng], 15, { animate: true });
    }
  }, [center.lat, center.lng]);

  // Render polylines & markers on layerGroup
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    // Route polylines with tactical glow
    for (const poly of routePolylines) {
      if (poly.path.length < 2) continue;
      const latlngs: L.LatLngExpression[] = poly.path.map((p) => [p.lat, p.lng]);
      boundsPoints.push(...latlngs);

      if (poly.glow) {
        L.polyline(latlngs, {
          color: poly.color,
          weight: 11,
          opacity: 0.25,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);
      }

      L.polyline(latlngs, {
        color: poly.color,
        weight: 4.5,
        opacity: 0.95,
        dashArray: poly.dashed ? '10 8' : undefined,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(group);
    }

    // Hospital markers (both partner and real-world hospitals)
    const allHospitals = hospitals.length > 0 ? hospitals : hospital ? [hospital] : [];
    for (const h of allHospitals) {
      boundsPoints.push([h.location.lat, h.location.lng]);
      const distLabel =
        h.distanceMeters !== undefined
          ? ` • ${(h.distanceMeters / 1000).toFixed(1)} km`
          : '';
      const hospIcon = L.divIcon({
        className: '',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `<div style="width:28px;height:28px;border-radius:8px;background:#0F172A;border:2px solid ${
          h.isPartner ? '#10B981' : '#3B82F6'
        };color:${h.isPartner ? '#34D399' : '#60A5FA'};font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 16px rgba(59,130,246,0.5);">H</div>`,
      });
      L.marker([h.location.lat, h.location.lng], { icon: hospIcon })
        .bindTooltip(`${h.name}${distLabel}`, { direction: 'top' })
        .addTo(group);
    }

    // Traffic Junction markers
    for (const j of junctions) {
      boundsPoints.push([j.location.lat, j.location.lng]);
      const color =
        j.status === 'CLEARED' ? '#10B981' : j.status === 'CLEARING' ? '#F97316' : '#EF4444';
      const jIcon = L.divIcon({
        className: '',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
        html: `<div style="width:16px;height:16px;border-radius:9999px;background:${color};border:2px solid #0A0E17;box-shadow:0 0 12px ${color};"></div>`,
      });
      L.marker([j.location.lat, j.location.lng], { icon: jIcon })
        .bindTooltip(`${j.name} (${j.status})`, { direction: 'top' })
        .addTo(group);
    }

    // User location blue pulse + accuracy halo (hidden when rendered via driver's own ambulance marker)
    const hasSelfAmbulance = Boolean(
      myDriverId && ambulances.some((a) => a.driverId === myDriverId)
    );
    if (userLocation && !hasSelfAmbulance) {
      L.circle([userLocation.lat, userLocation.lng], {
        radius: 60,
        color: '#3B82F6',
        weight: 1,
        opacity: 0.4,
        fillColor: '#3B82F6',
        fillOpacity: 0.12,
      }).addTo(group);

      const userIcon = L.divIcon({
        className: '',
        iconSize: [44, 44],
        iconAnchor: [22, 22],
        html: `<div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
          <div style="position:absolute;width:36px;height:36px;border-radius:9999px;background:rgba(59,130,246,0.28);border:1.5px solid rgba(96,165,250,0.7);"></div>
          <div style="width:16px;height:16px;border-radius:9999px;background:#3B82F6;border:2.5px solid #FFFFFF;box-shadow:0 0 18px rgba(59,130,246,0.95);"></div>
          <div style="position:absolute;top:-14px;padding:1px 6px;border-radius:9999px;background:#0F172A;border:1px solid #3B82F6;color:#93C5FD;font-size:9px;font-weight:800;letter-spacing:0.04em;white-space:nowrap;">YOU</div>
        </div>`,
      });
      L.marker([userLocation.lat, userLocation.lng], { icon: userIcon, zIndexOffset: 1000 })
        .bindTooltip(`Your Location (${userLocation.lat.toFixed(5)}, ${userLocation.lng.toFixed(5)})`, {
          direction: 'top',
        })
        .addTo(group);
    }

    // Accident beacon
    if (accidentLocation) {
      boundsPoints.push([accidentLocation.lat, accidentLocation.lng]);
      const accIcon = L.divIcon({
        className: '',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `<div style="width:26px;height:26px;border-radius:9999px;background:#EF4444;border:2.5px solid #FEE2E2;color:#FFFFFF;font-weight:900;font-size:13px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 22px rgba(239,68,68,0.9);">!</div>`,
      });
      L.marker([accidentLocation.lat, accidentLocation.lng], { icon: accIcon })
        .bindTooltip('Accident Site', { direction: 'top' })
        .addTo(group);
    }

    // Ambulance units with live directional heading indicator
    for (const amb of ambulances) {
      const isSelf = Boolean(myDriverId && amb.driverId === myDriverId);
      const pos = isSelf && userLocation ? userLocation : amb.location;
      const heading = amb.heading ?? 0;
      boundsPoints.push([pos.lat, pos.lng]);
      const ambIcon = L.divIcon({
        className: '',
        iconSize: [isSelf ? 96 : 68, 28],
        iconAnchor: [isSelf ? 48 : 34, 14],
        html: `<div style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:9999px;background:${
          isSelf ? '#EA580C' : '#F97316'
        };border:2px solid ${
          isSelf ? '#FFFFFF' : '#FFEDD5'
        };color:#FFFFFF;font-weight:800;font-size:10px;white-space:nowrap;box-shadow:0 0 18px rgba(249,115,22,0.9);">
          <span style="display:inline-block;transform:rotate(${heading}deg);font-size:10px;line-height:1;">▲</span>
          <span>${amb.callsign}${isSelf ? ' (YOU)' : ''}</span>
        </div>`,
      });
      L.marker([pos.lat, pos.lng], {
        icon: ambIcon,
        zIndexOffset: isSelf ? 1000 : 500,
      })
        .bindTooltip(
          `${amb.callsign}${isSelf ? ' (You)' : ''} • ${amb.plateNumber}`,
          { direction: 'top' }
        )
        .addTo(group);
    }

    // Only auto-fit bounds when a new route polyline appears, so user zoom-out is never overridden
    const routeKey = routePolylines
      .map((p) => `${p.path.length}:${p.path[0]?.lat ?? ''}:${p.path[p.path.length - 1]?.lat ?? ''}`)
      .join('|');
    if (routeKey && routeKey !== lastRouteKeyRef.current && boundsPoints.length >= 2) {
      lastRouteKeyRef.current = routeKey;
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [45, 45], maxZoom: 16 });
    }
  }, [accidentLocation, ambulances, hospital, hospitals, junctions, myDriverId, routePolylines, userLocation]);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();
  const handleRecenter = () => {
    const target = userLocation ?? center;
    mapRef.current?.setView([target.lat, target.lng], 15, { animate: true });
  };

  return (
    <div className={`relative overflow-hidden bg-[#0A0E17] ${className}`}>
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Zoom & Re-center Controls */}
      <div className="absolute top-3 right-3 z-[400] flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          className="w-9 h-9 rounded-xl bg-[#111827]/90 border border-white/15 text-slate-200 hover:text-white hover:bg-[#1E293B] flex items-center justify-center shadow-lg cursor-pointer backdrop-blur-md transition"
          title="Zoom in"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          className="w-9 h-9 rounded-xl bg-[#111827]/90 border border-white/15 text-slate-200 hover:text-white hover:bg-[#1E293B] flex items-center justify-center shadow-lg cursor-pointer backdrop-blur-md transition"
          title="Zoom out"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          className="w-9 h-9 rounded-xl bg-blue-600/90 border border-blue-400/50 text-white hover:bg-blue-500 flex items-center justify-center shadow-[0_0_16px_rgba(37,99,235,0.45)] cursor-pointer backdrop-blur-md transition"
          title="Re-center on my location"
        >
          <Crosshair className="w-4 h-4" />
        </button>
      </div>

      {TOMTOM_API_KEY && TOMTOM_API_KEY.trim().length > 0 && (
        <div className="absolute bottom-3 left-3 z-[400] pointer-events-none">
          <div className="px-2.5 py-1 rounded-full bg-[#111827]/90 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold tracking-wider uppercase backdrop-blur-md flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            TomTom Live Traffic
          </div>
        </div>
      )}

      {showCorridorBadge && (
        <div className="absolute top-3 right-3 z-[400] pointer-events-none">
          <div className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold tracking-wider uppercase backdrop-blur-md shadow-[0_0_20px_rgba(16,185,129,0.35)]">
            Active Green Corridor
          </div>
        </div>
      )}
    </div>
  );
};

export const TacticalMap: React.FC<TacticalMapProps> = (props) => {
  if (GOOGLE_MAPS_API_KEY && GOOGLE_MAPS_API_KEY.trim().length > 0) {
    return <GoogleMapLayer {...props} apiKey={GOOGLE_MAPS_API_KEY} />;
  }
  return <LiveLeafletDarkMap {...props} />;
};
