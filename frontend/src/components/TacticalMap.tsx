import React, { useMemo } from 'react';
import { GoogleMap, Marker, Polyline, useJsApiLoader } from '@react-google-maps/api';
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
  showCorridorBadge?: boolean;
  className?: string;
}

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

interface Bounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

function computeBounds(points: LatLng[], fallbackCenter: LatLng): Bounds {
  const valid = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (valid.length === 0) {
    return {
      minLat: fallbackCenter.lat - 0.012,
      maxLat: fallbackCenter.lat + 0.012,
      minLng: fallbackCenter.lng - 0.016,
      maxLng: fallbackCenter.lng + 0.016,
    };
  }

  let minLat = Math.min(...valid.map((p) => p.lat));
  let maxLat = Math.max(...valid.map((p) => p.lat));
  let minLng = Math.min(...valid.map((p) => p.lng));
  let maxLng = Math.max(...valid.map((p) => p.lng));

  const padLat = Math.max(0.012, (maxLat - minLat) * 0.35);
  const padLng = Math.max(0.016, (maxLng - minLng) * 0.35);

  return {
    minLat: minLat - padLat,
    maxLat: maxLat + padLat,
    minLng: minLng - padLng,
    maxLng: maxLng + padLng,
  };
}

function projectWithBounds(point: LatLng, b: Bounds): { x: number; y: number } {
  const x = ((point.lng - b.minLng) / Math.max(0.0001, b.maxLng - b.minLng)) * 1000;
  const y = (1 - (point.lat - b.minLat) / Math.max(0.0001, b.maxLat - b.minLat)) * 600;
  return { x, y };
}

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
      <FallbackTacticalSvgMap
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
          <Marker
            key={j.id}
            position={j.location}
            title={`${j.name}: ${j.status}`}
          />
        ))}
        {hospital && <Marker position={hospital.location} title={hospital.name} />}
      </GoogleMap>
    </div>
  );
};

const FallbackTacticalSvgMap: React.FC<TacticalMapProps> = ({
  center = MAP_DEFAULT_CENTER,
  routePolylines = [],
  accidentLocation,
  userLocation,
  ambulances = [],
  junctions = [],
  hospital,
  showCorridorBadge = false,
  className = 'w-full h-full',
}) => {
  const bounds = useMemo(() => {
    const pts: LatLng[] = [
      center,
      ...(userLocation ? [userLocation] : []),
      ...(accidentLocation ? [accidentLocation] : []),
      ...(hospital ? [hospital.location] : []),
      ...ambulances.map((a) => a.location),
      ...junctions.map((j) => j.location),
      ...routePolylines.flatMap((p) => p.path),
    ];
    return computeBounds(pts, center);
  }, [accidentLocation, ambulances, center, hospital, junctions, routePolylines, userLocation]);

  const projectToSvg = (pt: LatLng) => projectWithBounds(pt, bounds);

  return (
    <div className={`relative overflow-hidden bg-[#0D131F] select-none ${className}`}>
      <svg
        viewBox="0 0 1000 600"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
      >
        <defs>
          <filter id="glow-orange" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glow-green" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="red-radar" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="blue-radar" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Dark obsidian city blocks & water channel */}
        <rect width="1000" height="600" fill="#0D131F" />
        <path
          d="M0,490 Q240,455 430,520 T1000,480 L1000,600 L0,600 Z"
          fill="#060A12"
          opacity="0.9"
        />

        {/* Subtle tactical city grid */}
        <g stroke="#1E293B" strokeWidth="1.2" opacity="0.65">
          {Array.from({ length: 14 }).map((_, idx) => (
            <line key={`v-${idx}`} x1={idx * 80} y1="0" x2={idx * 80 - 40} y2="600" />
          ))}
          {Array.from({ length: 10 }).map((_, idx) => (
            <line key={`h-${idx}`} x1="0" y1={idx * 65} x2="1000" y2={idx * 65 + 20} />
          ))}
        </g>

        {/* Major arterial highways */}
        <g stroke="#263549" strokeWidth="8" strokeLinecap="round" fill="none" opacity="0.85">
          <path d="M 80 510 L 310 390 L 490 295 L 720 185 L 930 95" />
          <path d="M 140 120 L 390 220 L 490 295 L 680 430 L 890 520" />
          <path d="M 280 40 L 310 390 L 290 560" />
          <path d="M 650 30 L 720 185 L 760 440" />
        </g>

        {/* Muted road labels */}
        <g fill="#475569" fontSize="11" fontFamily="Inter, sans-serif" fontWeight="600">
          <text x="385" y="275" transform="rotate(-26 385 275)">
            4TH CROSS RD
          </text>
          <text x="580" y="195" transform="rotate(-24 580 195)">
            MG BYPASS CORRIDOR
          </text>
          <text x="175" y="155" transform="rotate(21 175 155)">
            SECTOR 14 LINK
          </text>
          <text x="745" y="340" transform="rotate(75 745 340)">
            TRAUMA AVE
          </text>
        </g>

        {/* Route Polylines */}
        {routePolylines.map((poly, idx) => {
          const pointsStr = poly.path
            .map((pt) => {
              const { x, y } = projectToSvg(pt);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <g key={idx}>
              {poly.glow && (
                <polyline
                  points={pointsStr}
                  fill="none"
                  stroke={poly.color}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.28"
                  filter={poly.color === '#10B981' ? 'url(#glow-green)' : 'url(#glow-orange)'}
                />
              )}
              <polyline
                points={pointsStr}
                fill="none"
                stroke={poly.color}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={poly.dashed ? '10 8' : undefined}
              />
            </g>
          );
        })}

        {/* Hospital Marker */}
        {hospital && (() => {
          const { x, y } = projectToSvg(hospital.location);
          return (
            <g transform={`translate(${x}, ${y})`}>
              <circle r="24" fill="url(#blue-radar)" />
              <rect
                x="-13"
                y="-13"
                width="26"
                height="26"
                rx="7"
                fill="#0F172A"
                stroke="#3B82F6"
                strokeWidth="2"
              />
              <text
                x="0"
                y="5"
                textAnchor="middle"
                fill="#60A5FA"
                fontSize="14"
                fontWeight="800"
              >
                H
              </text>
              <text
                x="0"
                y="28"
                textAnchor="middle"
                fill="#93C5FD"
                fontSize="10"
                fontWeight="700"
              >
                TRAUMA CTR
              </text>
            </g>
          );
        })()}

        {/* Traffic Junction Markers */}
        {junctions.map((j) => {
          const { x, y } = projectToSvg(j.location);
          const color =
            j.status === 'CLEARED'
              ? '#10B981'
              : j.status === 'CLEARING'
                ? '#F97316'
                : '#EF4444';
          return (
            <g key={j.id} transform={`translate(${x}, ${y})`}>
              <circle r="14" fill={color} opacity="0.22" />
              <circle r="6" fill={color} stroke="#0A0E17" strokeWidth="2" />
              <rect
                x="-34"
                y="-28"
                width="68"
                height="16"
                rx="4"
                fill="#111827"
                stroke={color}
                strokeWidth="1"
              />
              <text
                x="0"
                y="-17"
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="9"
                fontWeight="700"
              >
                {j.name}
              </text>
            </g>
          );
        })}

        {/* User Location Blue Pulse */}
        {userLocation && (() => {
          const { x, y } = projectToSvg(userLocation);
          return (
            <g transform={`translate(${x}, ${y})`}>
              <circle r="28" fill="url(#blue-radar)" />
              <circle r="8" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="2.5" />
            </g>
          );
        })()}

        {/* Accident Site Red Beacon */}
        {accidentLocation && (() => {
          const { x, y } = projectToSvg(accidentLocation);
          return (
            <g transform={`translate(${x}, ${y})`}>
              <circle r="38" fill="url(#red-radar)">
                <animate attributeName="r" values="24;42;24" dur="2s" repeatCount="indefinite" />
                <animate
                  attributeName="opacity"
                  values="0.8;0.2;0.8"
                  dur="2s"
                  repeatCount="indefinite"
                />
              </circle>
              <circle r="11" fill="#EF4444" stroke="#FEE2E2" strokeWidth="2.5" />
              <text x="0" y="4" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="900">
                !
              </text>
            </g>
          );
        })()}

        {/* Ambulance Units */}
        {ambulances.map((amb) => {
          const { x, y } = projectToSvg(amb.location);
          const isPrimary = amb.id === 'amb-08';
          return (
            <g key={amb.id} transform={`translate(${x}, ${y})`}>
              {isPrimary && (
                <circle r="22" fill="#F97316" opacity="0.24">
                  <animate attributeName="r" values="16;26;16" dur="1.4s" repeatCount="indefinite" />
                </circle>
              )}
              <rect
                x="-14"
                y="-10"
                width="28"
                height="20"
                rx="6"
                fill={isPrimary ? '#F97316' : '#1E293B'}
                stroke={isPrimary ? '#FFEDD5' : '#475569'}
                strokeWidth="1.5"
              />
              <text
                x="0"
                y="3.5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="9"
                fontWeight="800"
              >
                +
              </text>
              <text
                x="0"
                y="22"
                textAnchor="middle"
                fill={isPrimary ? '#FDBA74' : '#94A3B8'}
                fontSize="9"
                fontWeight="700"
              >
                {amb.callsign}
              </text>
            </g>
          );
        })}
      </svg>

      {showCorridorBadge && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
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
  return <FallbackTacticalSvgMap {...props} />;
};
