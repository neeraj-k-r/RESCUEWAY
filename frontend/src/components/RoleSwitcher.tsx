import React from 'react';
import { Ambulance, Building2, CarFront, ShieldAlert, Siren } from 'lucide-react';
import { useEmergency } from '../context/EmergencyContext';
import type { UserRole } from '../types/emergency';

const ROLE_OPTIONS: {
  role: UserRole;
  label: string;
  icon: React.ReactNode;
  accent: string;
}[] = [
  {
    role: 'CITIZEN',
    label: 'Citizen',
    icon: <Siren className="w-3.5 h-3.5" />,
    accent: 'text-red-400 border-red-500/40 bg-red-500/15',
  },
  {
    role: 'DRIVER',
    label: 'Driver',
    icon: <Ambulance className="w-3.5 h-3.5" />,
    accent: 'text-orange-400 border-orange-500/40 bg-orange-500/15',
  },
  {
    role: 'COMMUTER',
    label: 'Commuter',
    icon: <CarFront className="w-3.5 h-3.5" />,
    accent: 'text-red-300 border-red-500/40 bg-red-500/15',
  },
  {
    role: 'POLICE',
    label: 'Police',
    icon: <ShieldAlert className="w-3.5 h-3.5" />,
    accent: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15',
  },
  {
    role: 'HOSPITAL',
    label: 'Hospital',
    icon: <Building2 className="w-3.5 h-3.5" />,
    accent: 'text-blue-400 border-blue-500/40 bg-blue-500/15',
  },
];

export const RoleSwitcher: React.FC = () => {
  const { activeRole, setActiveRole } = useEmergency();

  return (
    <div className="fixed top-3 right-3 z-50 flex items-center gap-1 p-1 rounded-full bg-[#111827]/90 border border-white/10 backdrop-blur-xl shadow-2xl">
      {ROLE_OPTIONS.map((item) => {
        const isActive = activeRole === item.role;
        return (
          <button
            key={item.role}
            onClick={() => setActiveRole(item.role)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              isActive
                ? `${item.accent} border shadow-sm`
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
            title={`Switch to ${item.label} view`}
          >
            {item.icon}
            <span className="hidden sm:inline">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};
