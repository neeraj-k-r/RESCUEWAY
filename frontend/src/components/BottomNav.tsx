import React from 'react';
import { BellRing, Map, Radio, User } from 'lucide-react';
import { useEmergency } from '../context/EmergencyContext';
import type { CitizenNavTab } from '../types/emergency';

const NAV_ITEMS: { id: CitizenNavTab; label: string; icon: React.ReactNode }[] = [
  { id: 'report', label: 'Report', icon: <Radio className="w-4 h-4" /> },
  { id: 'live_map', label: 'Live Map', icon: <Map className="w-4 h-4" /> },
  { id: 'alerts', label: 'Traffic Alerts', icon: <BellRing className="w-4 h-4" /> },
  { id: 'profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
];

export const BottomNav: React.FC = () => {
  const { citizenTab, setCitizenTab, incident, trafficAlerts } = useEmergency();
  const activeAlertsCount = trafficAlerts.filter((a) => a.active).length;

  return (
    <nav className="w-full bg-[#0D131F]/95 border-t border-white/[0.08] px-2 sm:px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around backdrop-blur-xl shrink-0">
      {NAV_ITEMS.map((item) => {
        const isActive = citizenTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setCitizenTab(item.id)}
            className={`relative flex flex-col items-center gap-1 px-2.5 sm:px-4 py-1.5 rounded-2xl transition-all cursor-pointer ${
              isActive
                ? 'text-red-400 bg-red-500/10 border border-red-500/25 shadow-[0_0_16px_rgba(239,68,68,0.12)]'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            {item.icon}
            <span className="text-[11px] font-semibold">{item.label}</span>
            {item.id === 'live_map' && incident && incident.status !== 'IDLE' && (
              <span className="absolute top-1 right-2.5 w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
            )}
            {item.id === 'alerts' && activeAlertsCount > 0 && (
              <span className="absolute top-0.5 right-2 px-1 min-w-[16px] h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow">
                {activeAlertsCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
