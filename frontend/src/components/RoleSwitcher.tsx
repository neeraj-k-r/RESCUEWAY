import React from 'react';
import { Ambulance, Building2, CarFront, LogIn, LogOut, ShieldAlert, Siren } from 'lucide-react';
import { useEmergency } from '../context/EmergencyContext';
import type { UserRole } from '../types/emergency';

const ROLE_META: Record<
  UserRole,
  { label: string; icon: React.ReactNode; accent: string }
> = {
  CITIZEN: {
    label: 'Citizen',
    icon: <Siren className="w-3.5 h-3.5" />,
    accent: 'text-red-400 border-red-500/40 bg-red-500/15',
  },
  DRIVER: {
    label: 'Driver',
    icon: <Ambulance className="w-3.5 h-3.5" />,
    accent: 'text-orange-400 border-orange-500/40 bg-orange-500/15',
  },
  COMMUTER: {
    label: 'Commuter',
    icon: <CarFront className="w-3.5 h-3.5" />,
    accent: 'text-red-300 border-red-500/40 bg-red-500/15',
  },
  POLICE: {
    label: 'Police',
    icon: <ShieldAlert className="w-3.5 h-3.5" />,
    accent: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15',
  },
  HOSPITAL: {
    label: 'Hospital',
    icon: <Building2 className="w-3.5 h-3.5" />,
    accent: 'text-blue-400 border-blue-500/40 bg-blue-500/15',
  },
};

export const RoleSwitcher: React.FC = () => {
  const { user, activeRole, setActiveRole, setShowOnboarding, logout } = useEmergency();

  if (!user) {
    return (
      <button
        onClick={() => setShowOnboarding(true)}
        className="fixed top-3 right-3 z-50 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow-xl cursor-pointer"
      >
        <LogIn className="w-3.5 h-3.5" />
        Sign In / Register
      </button>
    );
  }

  // Citizens with Commuter Mode can toggle between Citizen & Commuter Yield View;
  // all other roles see only their own dashboard.
  const allowedRoles: UserRole[] =
    user.role === 'CITIZEN' && user.commuterMode
      ? ['CITIZEN', 'COMMUTER']
      : [user.role];

  return (
    <div className="fixed top-2.5 right-2.5 sm:top-3 sm:right-3 z-50 flex items-center gap-1 p-1 rounded-full bg-[#111827]/90 border border-white/10 backdrop-blur-xl shadow-2xl">
      {allowedRoles.map((role) => {
        const meta = ROLE_META[role];
        const isActive = activeRole === role;
        return (
          <button
            key={role}
            onClick={() => setActiveRole(role)}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              isActive
                ? `${meta.accent} border shadow-sm`
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            {meta.icon}
            <span>{meta.label}</span>
          </button>
        );
      })}
      <button
        onClick={logout}
        className="p-1.5 rounded-full text-slate-400 hover:text-red-300 hover:bg-red-500/15 transition cursor-pointer"
        title="Sign Out"
      >
        <LogOut className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
