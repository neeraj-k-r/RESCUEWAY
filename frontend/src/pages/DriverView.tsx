import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Gauge,
  Navigation,
  Route,
  Search,
} from 'lucide-react';
import { TacticalMap } from '../components/TacticalMap';
import { useEmergency } from '../context/EmergencyContext';
import { rescueApi } from '../services/api';
import type { HospitalFacility, LatLng } from '../types/emergency';

function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Number((2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))).toFixed(2));
}

function approxMinsFromKm(km: number): number {
  // Approximate urban ambulance speed ~30 km/h (2 mins per km, minimum 2 mins)
  return Math.max(2, Math.round(km * 2.1));
}

export const DriverView: React.FC = () => {
  const {
    user,
    userLocation,
    incident,
    ambulances,
    activeAmbulance,
    hospital,
    hospitals,
    acceptDispatch,
    markPatientPicked,
    completeTrip,
    notify,
  } = useEmergency();

  const [selectedHospitalId, setSelectedHospitalId] = useState<string>('');
  const [hospitalSearch, setHospitalSearch] = useState<string>('');
  const [searchedHospitals, setSearchedHospitals] = useState<HospitalFacility[]>([]);
  const [searching, setSearching] = useState<boolean>(false);

  // Live TomTom search when typing in the hospital search bar
  useEffect(() => {
    const q = hospitalSearch.trim();
    if (q.length < 2) {
      setSearchedHospitals([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await rescueApi.searchHospitals(q, userLocation.lat, userLocation.lng);
        setSearchedHospitals(
          res.hospitals.map((h) => ({
            id: h.id,
            name: h.name,
            address: h.address,
            phone: h.phone,
            distanceMeters: h.distance_meters !== undefined ? Number(h.distance_meters) : undefined,
            isPartner: h.is_partner ?? false,
            location: { lat: Number(h.lat), lng: Number(h.lng) },
            icuBed: h.available_beds !== null ? `${h.available_beds} Beds` : 'Emergency Unit',
            bedStatus: 'AVAILABLE',
            traumaTeam: h.is_partner ? 'RescueWay Partner Team' : 'Hospital ER',
            teamStatus: 'ASSEMBLED',
            standbyAtBay: h.is_open,
          }))
        );
      } catch {
        // Keep local filtered results if search fails
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [hospitalSearch, userLocation.lat, userLocation.lng]);

  const displayedHospitals = useMemo(() => {
    const q = hospitalSearch.trim().toLowerCase();
    if (!q) return hospitals;

    const localMatches = hospitals.filter(
      (h) =>
        h.name.toLowerCase().includes(q) ||
        (h.address ?? '').toLowerCase().includes(q)
    );
    const seen = new Set(localMatches.map((h) => h.name.toLowerCase()));
    return [
      ...localMatches,
      ...searchedHospitals.filter((h) => !seen.has(h.name.toLowerCase())),
    ];
  }, [hospitalSearch, hospitals, searchedHospitals]);

  const allKnownHospitals = useMemo(() => {
    const map = new Map<string, HospitalFacility>();
    for (const h of hospitals) map.set(h.id, h);
    for (const h of searchedHospitals) map.set(h.id, h);
    return Array.from(map.values());
  }, [hospitals, searchedHospitals]);

  const chosenHospital: HospitalFacility | undefined = useMemo(() => {
    if (incident?.status === 'PATIENT_PICKED' && incident.hospitalName) {
      const matched = allKnownHospitals.find(
        (h) => h.id === incident.hospitalId || h.name === incident.hospitalName
      );
      if (matched) return matched;
      if (incident.hospitalLocation) {
        return {
          id: incident.hospitalId || 'selected-hospital',
          name: incident.hospitalName,
          location: incident.hospitalLocation,
          icuBed: 'Emergency Unit',
          bedStatus: 'AVAILABLE',
          traumaTeam: 'Hospital ER',
          teamStatus: 'ASSEMBLED',
          standbyAtBay: true,
        };
      }
    }
    if (selectedHospitalId) {
      return allKnownHospitals.find((h) => h.id === selectedHospitalId);
    }
    if (incident?.hospitalId) {
      return allKnownHospitals.find((h) => h.id === incident.hospitalId);
    }
    return undefined;
  }, [
    allKnownHospitals,
    incident?.hospitalId,
    incident?.hospitalLocation,
    incident?.hospitalName,
    incident?.status,
    selectedHospitalId,
  ]);

  const attachedHospitalDistanceKm = chosenHospital
    ? haversineKm(userLocation, chosenHospital.location)
    : null;
  const attachedApproxMins =
    attachedHospitalDistanceKm !== null ? approxMinsFromKm(attachedHospitalDistanceKm) : null;

  const etaMins = incident ? Math.max(1, Math.ceil(incident.etaSeconds / 60)) : 0;
  const isTransporting = incident?.status === 'PATIENT_PICKED';
  const activeRoute = incident
    ? isTransporting
      ? incident.routeToHospital
      : incident.routeToAccident
    : [];

  const roadBadgeClass =
    incident?.roadCondition === 'HEAVY'
      ? 'bg-red-500/15 border-red-500/40 text-red-300'
      : incident?.roadCondition === 'MODERATE'
        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';

  return (
    <div className="h-full flex flex-col bg-[#0A0E17] overflow-y-auto">
      <div className="px-4 py-3 bg-[#111827] border-b border-white/[0.08]">
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/40">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span className="text-xs font-extrabold tracking-wide text-red-200 uppercase">
              {!incident
                ? 'STANDBY • LISTENING FOR DISPATCHES'
                : incident.status === 'COMPLETED'
                  ? 'TRIP COMPLETED • UNIT AVAILABLE'
                  : `INCIDENT #${incident.code} • ETA: ${etaMins} MINS`}
            </span>
          </div>
          <span className="font-mono-hud text-[11px] font-bold text-orange-300">
            {activeAmbulance?.plateNumber ?? 'UNIT'}
          </span>
        </div>
      </div>

      <div className="relative h-60 sm:flex-1 min-h-[220px] shrink-0">
        <TacticalMap
          center={activeAmbulance?.location ?? userLocation}
          routePolylines={
            activeRoute.length >= 2
              ? [{ path: activeRoute, color: '#F97316', glow: true }]
              : []
          }
          accidentLocation={incident?.location ?? null}
          userLocation={userLocation}
          ambulances={ambulances}
          hospital={chosenHospital ?? hospital}
          hospitals={hospitals}
          myDriverId={user?.role === 'DRIVER' ? user.id : null}
        />

        {incident && incident.status !== 'COMPLETED' && (
          <div className="absolute top-3 left-3 max-w-[calc(100%-4.5rem)] flex items-center gap-2 px-3 py-2 rounded-xl bg-[#111827]/90 border border-orange-500/40 backdrop-blur-md shadow-lg">
            <Navigation className="w-4 h-4 text-orange-400 shrink-0" />
            <span className="text-xs font-semibold text-slate-100 truncate">
              {isTransporting
                ? `Routing to ${chosenHospital?.name ?? 'Selected Hospital'}`
                : `Routing to ${incident.address}`}
            </span>
          </div>
        )}
      </div>

      <div className="p-4 bg-[#111827] border-t border-white/[0.08] space-y-3">
        {incident ? (
          <>
            <div className="p-4 rounded-2xl bg-[#161E2E]/95 border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400 shrink-0">
                    <Route className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      Route Distance
                    </p>
                    <p className="font-mono-hud text-base font-extrabold text-slate-100">
                      {incident.distanceKm !== undefined
                        ? `${incident.distanceKm} km`
                        : chosenHospital?.distanceMeters !== undefined
                          ? `${(chosenHospital.distanceMeters / 1000).toFixed(1)} km`
                          : 'Calculating'}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${roadBadgeClass}`}
                >
                  <Gauge className="w-3.5 h-3.5" />
                  {incident.roadConditionLabel ?? 'Live Traffic-Aware'}
                </span>
              </div>

              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-400 uppercase font-semibold">Target</p>
                  <p className="text-sm font-bold text-slate-100 truncate">
                    {isTransporting
                      ? chosenHospital?.name ?? 'Assigned Hospital'
                      : incident.address}
                  </p>
                </div>
                <span className="px-2 py-1 rounded-lg bg-slate-800 text-[11px] font-mono-hud text-slate-300 shrink-0">
                  #{incident.code}
                </span>
              </div>

              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0 text-slate-300">
                  <Building2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="truncate">
                    Attached Hospital:{' '}
                    <strong className="text-slate-100">
                      {chosenHospital ? chosenHospital.name : 'Not selected yet'}
                    </strong>
                  </span>
                </div>
                <span className="font-mono-hud font-bold text-blue-300 shrink-0">
                  {attachedHospitalDistanceKm !== null
                    ? `${attachedHospitalDistanceKm} km • ~${attachedApproxMins} min`
                    : '—'}
                </span>
              </div>
            </div>

            {incident.status === 'REPORTED' && (
              <button
                onClick={() =>
                  acceptDispatch().catch((err) => notify((err as Error).message))
                }
                className="w-full py-3.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-extrabold text-sm tracking-wide shadow-[0_0_24px_rgba(249,115,22,0.4)] cursor-pointer"
              >
                ACCEPT DISPATCH • START NAVIGATION
              </button>
            )}

            {incident.status === 'ACCEPTED' && (
              <div className="space-y-2.5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-blue-400" />
                      Select Destination Hospital ({displayedHospitals.length})
                    </p>
                    {searching && (
                      <span className="text-[10px] text-blue-300 font-semibold animate-pulse">
                        Searching...
                      </span>
                    )}
                  </div>

                  {/* Hospital Search Bar */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={hospitalSearch}
                      onChange={(e) => setHospitalSearch(e.target.value)}
                      placeholder="Search hospital (e.g. TB Hospital, Trauma)..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {displayedHospitals.length === 0 ? (
                      <div className="p-3 rounded-xl bg-[#161E2E] border border-white/[0.08] text-xs text-slate-400 text-center">
                        No hospitals matched "{hospitalSearch}". Try another name.
                      </div>
                    ) : (
                      displayedHospitals.map((h) => {
                        const isSelected = chosenHospital?.id === h.id;
                        const kmNum =
                          h.distanceMeters !== undefined
                            ? Number((h.distanceMeters / 1000).toFixed(2))
                            : haversineKm(userLocation, h.location);
                        const mins = approxMinsFromKm(kmNum);
                        return (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => setSelectedHospitalId(h.id)}
                            className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                              isSelected
                                ? 'bg-blue-500/15 border-blue-500/60 text-white'
                                : 'bg-[#161E2E] border-white/[0.08] text-slate-300 hover:border-white/20'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold truncate">{h.name}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                                    h.isPartner
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-blue-500/20 text-blue-300'
                                  }`}
                                >
                                  {h.isPartner ? 'PARTNER' : 'HOSPITAL'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 truncate">
                                {h.address ?? 'Emergency Care'}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono-hud text-xs font-bold text-orange-300">
                                {kmNum} km
                              </p>
                              <p className="text-[10px] text-slate-400 flex items-center justify-end gap-1">
                                <Clock className="w-2.5 h-2.5" /> ~{mins} min
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <button
                  onClick={() => {
                    if (!chosenHospital) {
                      notify('Please select a destination hospital from the list above');
                      return;
                    }
                    markPatientPicked(chosenHospital).catch((err) =>
                      notify((err as Error).message)
                    );
                  }}
                  className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-slate-950 font-extrabold text-sm tracking-wide shadow-[0_0_24px_rgba(249,115,22,0.45)] cursor-pointer"
                >
                  {chosenHospital
                    ? `ARRIVED • PATIENT PICKED UP → ${chosenHospital.name}`
                    : 'SELECT A HOSPITAL ABOVE TO CONTINUE'}
                </button>
              </div>
            )}

            {incident.status === 'PATIENT_PICKED' && (
              <button
                onClick={() =>
                  completeTrip().catch((err) => notify((err as Error).message))
                }
                className="w-full py-3.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(16,185,129,0.45)] cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> COMPLETE TRIP • HANDOVER AT HOSPITAL
              </button>
            )}
          </>
        ) : (
          <div className="p-4 rounded-2xl bg-[#161E2E] border border-white/[0.08] text-center text-xs text-slate-400">
            No active emergency dispatches. Keep this terminal open to receive real-time{' '}
            <span className="font-mono-hud text-slate-200">emergency:dispatch_request</span> alerts.
          </div>
        )}
      </div>
    </div>
  );
};
