import React from 'react';
import { ShieldAlert, TrafficCone } from 'lucide-react';
import { TacticalMap } from '../components/TacticalMap';
import { useEmergency } from '../context/EmergencyContext';

export const PoliceView: React.FC = () => {
  const {
    userLocation,
    incident,
    ambulances,
    junctions,
    hospital,
    hospitals,
    clearJunction,
    notify,
  } = useEmergency();

  const polylines = incident
    ? [
        ...(incident.routeToAccident.length >= 2
          ? [{ path: incident.routeToAccident, color: '#10B981', glow: true }]
          : []),
        ...(incident.routeToHospital.length >= 2
          ? [{ path: incident.routeToHospital, color: '#10B981', glow: true }]
          : []),
      ]
    : [];

  return (
    <div className="h-full flex flex-col bg-[#0A0E17]">
      <div className="px-4 py-3 bg-[#111827] border-b border-white/[0.08] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-extrabold tracking-wider uppercase text-slate-100">
            Green Corridor Command
          </span>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
          {junctions.length > 0 ? 'CORRIDOR ACTIVE' : 'MONITORING'}
        </span>
      </div>

      <div className="relative flex-1 min-h-[240px]">
        <TacticalMap
          center={incident?.location ?? userLocation}
          routePolylines={polylines}
          accidentLocation={incident?.location ?? null}
          userLocation={userLocation}
          ambulances={ambulances}
          junctions={junctions}
          hospital={hospital}
          hospitals={hospitals}
          showCorridorBadge={junctions.length > 0}
        />
      </div>

      <div className="p-4 bg-[#111827] border-t border-white/[0.08] space-y-3">
        {junctions.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#161E2E] border border-white/[0.08] text-center text-xs text-slate-400">
            No active corridor alerts within 500m of your patrol coordinates.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {junctions.map((j) => {
              const isCleared = j.status === 'CLEARED';
              return (
                <div
                  key={j.id}
                  className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${
                    isCleared
                      ? 'bg-emerald-500/10 border-emerald-500/35'
                      : 'bg-red-500/10 border-red-500/35'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-100">{j.name}</p>
                      <p className="text-[11px] text-slate-400">{j.intersection}</p>
                    </div>
                    <TrafficCone
                      className={`w-4 h-4 shrink-0 ${
                        isCleared ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wider ${
                        isCleared ? 'text-emerald-300' : 'text-red-300'
                      }`}
                    >
                      {isCleared ? 'CLEARED' : `HOLD FOR ${j.assignedUnit}`}
                    </span>

                    {!isCleared && (
                      <button
                        onClick={() =>
                          clearJunction(j.id).catch((err) => notify((err as Error).message))
                        }
                        className="px-2 py-1 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold hover:bg-emerald-500/30 cursor-pointer"
                      >
                        CLEAR
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
