import React from 'react';
import { AlertTriangle, CheckCircle2, ChevronsRight, Radio } from 'lucide-react';
import { useEmergency } from '../context/EmergencyContext';

export const CommuterView: React.FC = () => {
  const { commuterYieldAlert, acknowledgeYield } = useEmergency();

  if (!commuterYieldAlert) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-[#0A0E17]">
        <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center mb-3">
          <CheckCircle2 className="w-7 h-7 text-emerald-400" />
        </div>
        <h2 className="text-lg font-extrabold text-slate-100">Corridor Clear</h2>
        <p className="text-xs text-slate-400 mt-1 max-w-sm">
          Commuter Mode is monitoring your GPS. If an ambulance enters within 1.2 km behind you along an active route, this screen will trigger a high-contrast yield alert.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col justify-between bg-[#0A0E17] overflow-y-auto">
      <div className="relative bg-gradient-to-b from-red-950/90 via-red-900/40 to-[#0A0E17] border-b border-red-500/30 px-4 pt-6 pb-5 text-center">
        <div className="flex items-center justify-center gap-2 mb-3 text-red-400 animate-chevron">
          <ChevronsRight className="w-5 h-5" />
          <div className="w-11 h-11 rounded-full bg-red-500/20 border-2 border-red-500 flex items-center justify-center shadow-[0_0_25px_rgba(239,68,68,0.6)]">
            <AlertTriangle className="w-6 h-6 text-red-400" />
          </div>
          <ChevronsRight className="w-5 h-5 rotate-180" />
        </div>

        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight uppercase">
          AMBULANCE APPROACHING —
          <span className="block text-red-400 font-mono-hud mt-1">
            {commuterYieldAlert.distanceMeters}m BEHIND YOU
          </span>
        </h1>

        <p className="mt-3 text-sm sm:text-base font-bold tracking-wide text-amber-200 uppercase">
          PLEASE PULL TO THE LEFT &amp; CLEAR THE LANE
        </p>
      </div>

      <div className="px-4 py-4 flex-1 flex flex-col justify-center">
        <div className="rounded-2xl bg-[#111827] border border-white/[0.08] overflow-hidden shadow-2xl">
          <div className="relative h-56 bg-[#0D131F] flex items-center justify-center overflow-hidden">
            <svg viewBox="0 0 400 220" className="w-full h-full">
              <rect width="400" height="220" fill="#0D131F" />
              <circle cx="200" cy="145" r="55" fill="none" stroke="#EF4444" strokeOpacity="0.22" strokeDasharray="4 4" />
              <circle cx="200" cy="145" r="95" fill="none" stroke="#EF4444" strokeOpacity="0.14" />
              <polygon points="155,0 245,0 320,220 80,220" fill="#1E293B" />
              <line x1="200" y1="0" x2="200" y2="220" stroke="#475569" strokeWidth="3" strokeDasharray="14 12" />
              <rect x="114" y="130" width="28" height="44" rx="6" fill="#3B82F6" stroke="#BFDBFE" strokeWidth="2" />
              <text x="128" y="156" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="800">YOU</text>
              <g>
                <circle cx="200" cy="140" r="28" fill="#EF4444" opacity="0.28">
                  <animate attributeName="r" values="20;34;20" dur="1s" repeatCount="indefinite" />
                </circle>
                <rect x="182" y="112" width="36" height="56" rx="8" fill="#F8FAFC" stroke="#EF4444" strokeWidth="2.5" />
                <text x="200" y="147" textAnchor="middle" fill="#DC2626" fontSize="14" fontWeight="900">+</text>
              </g>
            </svg>

            <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#0A0E17]/85 border border-white/10 text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-red-400 animate-pulse" />
              {commuterYieldAlert.ambulancePlate} • #{commuterYieldAlert.incidentCode}
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 bg-[#111827] border-t border-white/[0.08]">
        <button
          onClick={acknowledgeYield}
          className="w-full py-3.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(239,68,68,0.4)] cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          ACKNOWLEDGE • PULLED TO LEFT
        </button>
      </div>
    </div>
  );
};
