import React from 'react';
import { AlertTriangle, CheckCircle2, Navigation, Route } from 'lucide-react';
import { TacticalMap } from '../components/TacticalMap';
import { useEmergency } from '../context/EmergencyContext';

export const DriverView: React.FC = () => {
  const {
    userLocation,
    incident,
    ambulances,
    activeAmbulance,
    hospital,
    acceptDispatch,
    markPatientPicked,
    completeTrip,
    notify,
  } = useEmergency();

  const etaMins = incident ? Math.max(1, Math.ceil(incident.etaSeconds / 60)) : 0;
  const isTransporting = incident?.status === 'PATIENT_PICKED';
  const activeRoute = incident
    ? isTransporting
      ? incident.routeToHospital
      : incident.routeToAccident
    : [];

  return (
    <div className="h-full flex flex-col bg-[#0A0E17]">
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

      <div className="relative flex-1 min-h-[280px]">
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
          hospital={hospital}
        />

        {incident && incident.status !== 'COMPLETED' && (
          <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#111827]/90 border border-orange-500/40 backdrop-blur-md shadow-lg">
            <Navigation className="w-4 h-4 text-orange-400" />
            <span className="text-xs font-semibold text-slate-100">
              {isTransporting
                ? `Routing to ${hospital?.name ?? 'Nearest Open Hospital'}`
                : `Routing to ${incident.address}`}
            </span>
          </div>
        )}
      </div>

      <div className="p-4 bg-[#111827] border-t border-white/[0.08] space-y-3">
        {incident ? (
          <>
            <div className="p-3.5 rounded-2xl bg-[#161E2E] border border-white/[0.08] space-y-2.5">
              <div className="flex items-start gap-2.5">
                <Route className="w-4 h-4 text-orange-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-400 uppercase font-semibold">Route</p>
                  <p className="text-sm font-bold text-slate-100">
                    {isTransporting
                      ? 'Traffic-Aware Hospital Corridor'
                      : 'Traffic-Aware Dispatch Route'}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-400 uppercase font-semibold">Target</p>
                  <p className="text-sm font-bold text-slate-100">
                    {isTransporting ? hospital?.name ?? 'Assigned Hospital' : incident.address}
                  </p>
                </div>
                <span className="px-2 py-1 rounded-lg bg-slate-800 text-[11px] font-mono-hud text-slate-300">
                  #{incident.code}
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
              <button
                onClick={() =>
                  markPatientPicked().catch((err) => notify((err as Error).message))
                }
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-slate-950 font-extrabold text-sm tracking-wide shadow-[0_0_24px_rgba(249,115,22,0.45)] cursor-pointer"
              >
                ARRIVED • PATIENT PICKED UP
              </button>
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
