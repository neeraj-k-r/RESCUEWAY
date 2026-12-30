import React from 'react';
import {
  Activity,
  Ambulance,
  BedDouble,
  Building2,
  Clock,
  MapPin,
  Phone,
  Users,
} from 'lucide-react';
import { TacticalMap } from '../components/TacticalMap';
import { useEmergency } from '../context/EmergencyContext';

export const HospitalView: React.FC = () => {
  const {
    userLocation,
    incident,
    ambulances,
    activeAmbulance,
    hospital,
    hospitals,
    toggleHospitalStandby,
    updateHospitalBeds,
    notify,
  } = useEmergency();

  const etaMins = incident ? Math.max(1, Math.ceil(incident.etaSeconds / 60)) : 0;

  return (
    <div className="h-full flex flex-col bg-[#0A0E17] overflow-y-auto">
      <div className="px-4 py-3 bg-[#111827] border-b border-white/[0.08]">
        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-red-500/15 border border-red-500/40">
          <div className="flex items-center gap-2.5">
            <Ambulance className="w-4 h-4 text-red-400 shrink-0" />
            <div>
              <p className="text-xs font-extrabold tracking-wide text-red-200 uppercase">
                {incident
                  ? `INCOMING AMBULANCE • ${activeAmbulance?.plateNumber ?? incident.code}`
                  : `${hospitals.length} NEARBY HOSPITALS ACCESSIBLE`}
              </p>
              <p className="text-[11px] text-slate-300">
                {hospital?.name ?? 'Scanning nearby hospitals around your GPS'}
              </p>
            </div>
          </div>
          {incident && (
            <span className="font-mono-hud text-xs font-extrabold px-2.5 py-1 rounded-lg bg-red-500/25 text-red-200">
              ETA: {etaMins} MINS
            </span>
          )}
        </div>
      </div>

      <div className="relative h-60 shrink-0">
        <TacticalMap
          center={hospital?.location ?? userLocation}
          routePolylines={
            incident && incident.routeToHospital.length >= 2
              ? [{ path: incident.routeToHospital, color: '#3B82F6', glow: true }]
              : []
          }
          userLocation={userLocation}
          ambulances={ambulances}
          hospital={hospital}
          hospitals={hospitals}
        />
        <div className="absolute top-3 left-3 max-w-[calc(100%-4.5rem)] px-3 py-1.5 rounded-xl bg-[#0F172A]/90 border border-blue-500/35 text-xs font-semibold text-blue-300 flex items-center gap-1.5 backdrop-blur-md truncate">
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          Nearby Hospitals ({hospitals.length})
        </div>
      </div>

      <div className="p-4 bg-[#111827] border-t border-white/[0.08] space-y-3">
        <div className="p-3.5 rounded-2xl bg-[#161E2E] border border-white/[0.08]">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Patient Status
            </span>
            {incident && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-400">
                <Activity className="w-3.5 h-3.5" /> ACTIVE DISPATCH
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-slate-100">
            {incident ? incident.patientSummary : 'Awaiting incoming patient telemetry'}
          </p>
        </div>

        {hospital && hospital.isPartner && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[#161E2E] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                    <BedDouble className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-100">{hospital.icuBed}</p>
                    <p className="text-[11px] font-semibold text-emerald-400">
                      {hospital.bedStatus}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      updateHospitalBeds(-1).catch((err) => notify((err as Error).message))
                    }
                    className="px-2 py-1 rounded-md bg-slate-800 border border-white/10 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    -1
                  </button>
                  <button
                    onClick={() =>
                      updateHospitalBeds(1).catch((err) => notify((err as Error).message))
                    }
                    className="px-2 py-1 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                  >
                    +1
                  </button>
                  <button
                    onClick={() =>
                      updateHospitalBeds(5).catch((err) => notify((err as Error).message))
                    }
                    className="px-2 py-1 rounded-md bg-blue-500/20 border border-blue-500/40 text-xs font-bold text-blue-300 hover:bg-blue-500/30 cursor-pointer"
                  >
                    +5
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#161E2E] border border-white/[0.08] flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-100">{hospital.traumaTeam}</p>
                  <p className="text-[11px] font-semibold text-emerald-400">
                    {hospital.teamStatus}
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={() =>
                toggleHospitalStandby().catch((err) => notify((err as Error).message))
              }
              className={`w-full p-3.5 rounded-xl border flex items-center justify-between transition cursor-pointer ${
                hospital.standbyAtBay
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-[#161E2E] border-white/[0.08] text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-blue-400" />
                <div className="text-left">
                  <p className="text-[11px] text-slate-400 uppercase font-semibold">Status</p>
                  <p className="text-xs font-bold tracking-wide uppercase">
                    STANDBY AT AMBULANCE BAY
                  </p>
                </div>
              </div>
              <div
                className={`w-11 h-6 rounded-full p-0.5 transition ${
                  hospital.standbyAtBay ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    hospital.standbyAtBay ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </div>
            </button>
          </>
        )}

        {/* Real-World Nearby Hospitals Directory */}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Nearby Hospitals (Live GPS Directory)
          </p>
          {hospitals.length === 0 ? (
            <div className="p-3 rounded-xl bg-[#161E2E] border border-white/[0.08] text-xs text-slate-400">
              No hospitals found within 15 km of current coordinates.
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {hospitals.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-xl bg-[#161E2E] border border-white/[0.08] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-slate-100 truncate">{h.name}</p>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                          h.isPartner
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-blue-500/20 text-blue-300'
                        }`}
                      >
                        {h.isPartner ? 'PARTNER' : 'VERIFIED'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5 flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      {h.address ?? `${h.location.lat.toFixed(4)}, ${h.location.lng.toFixed(4)}`}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    {h.distanceMeters !== undefined && (
                      <p className="text-[11px] font-mono-hud font-bold text-blue-300">
                        {(h.distanceMeters / 1000).toFixed(1)} km
                      </p>
                    )}
                    {h.phone && (
                      <a
                        href={`tel:${h.phone}`}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 hover:underline"
                      >
                        <Phone className="w-3 h-3" /> Call
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
