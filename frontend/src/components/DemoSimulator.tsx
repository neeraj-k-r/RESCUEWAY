import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  LogOut,
  Radio,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { useEmergency } from '../context/EmergencyContext';

export const DemoSimulator: React.FC = () => {
  const {
    user,
    incident,
    socketConnected,
    refreshLiveState,
    setShowOnboarding,
    logout,
  } = useEmergency();

  // Collapsed by default so the operational map/UI stays clean and unobstructed
  const [collapsed, setCollapsed] = useState<boolean>(true);

  return (
    <div className="hidden sm:block fixed bottom-3 left-3 z-40 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-[#111827]/95 border border-white/10 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.65)] overflow-hidden transition-all">
      <button
        onClick={() => setCollapsed((c) => !c)}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-2 bg-[#161E2E]/90 hover:bg-[#1C263B]/90 transition cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Radio
            className={`w-3.5 h-3.5 ${
              socketConnected ? 'text-emerald-400 animate-pulse' : 'text-amber-400'
            }`}
          />
          <span className="text-[11px] font-bold tracking-wide uppercase text-slate-200">
            {user ? user.name.split(' ')[0] : 'Session'}
          </span>
          {incident && (
            <span className="font-mono-hud text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300">
              #{incident.code}
            </span>
          )}
        </div>
        {collapsed ? (
          <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        )}
      </button>

      {!collapsed && (
        <div className="w-68 p-3 space-y-2.5 text-xs border-t border-white/[0.08]">
          <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#0A0E17] border border-white/[0.06]">
            <span className="text-slate-400">Active Incident</span>
            <span className="font-mono-hud font-bold text-orange-400">
              {incident ? `#${incident.code} (${incident.status})` : 'NONE'}
            </span>
          </div>

          {user ? (
            <div className="px-2.5 py-2 rounded-lg bg-[#0A0E17] border border-white/[0.06] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-100 truncate">{user.name}</span>
                <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 text-[10px] font-bold">
                  {user.role}
                </span>
              </div>
              <p className="text-[11px] font-mono-hud text-slate-400">{user.phone}</p>
            </div>
          ) : (
            <div className="px-2.5 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px]">
              Sign in or register to dispatch &amp; receive live alerts.
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => refreshLiveState()}
              className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg font-semibold bg-slate-800/80 text-slate-200 border border-white/10 hover:bg-slate-700/80 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sync DB
            </button>

            {user ? (
              <button
                onClick={logout}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg font-semibold bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            ) : (
              <button
                onClick={() => setShowOnboarding(true)}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/40 hover:bg-blue-500/30 transition cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> Sign In
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
