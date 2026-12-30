import React from 'react';
import { ShieldPlus, X } from 'lucide-react';
import { DemoSimulator } from './components/DemoSimulator';
import { OnboardingFlow } from './components/OnboardingFlow';
import { RoleSwitcher } from './components/RoleSwitcher';
import { EmergencyProvider, useEmergency } from './context/EmergencyContext';
import { CitizenView } from './pages/CitizenView';
import { CommuterView } from './pages/CommuterView';
import { DriverView } from './pages/DriverView';
import { HospitalView } from './pages/HospitalView';
import { PoliceView } from './pages/PoliceView';

const RescueWayShell: React.FC = () => {
  const { activeRole, socketConnected, toastMessage, dismissToast } = useEmergency();

  return (
    <div className="min-h-[100dvh] w-full bg-[#070B12] text-slate-100 flex flex-col relative overflow-hidden">
      {/* Subtle tactical ambient backdrop */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(239,68,68,0.06),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(59,130,246,0.05),transparent_50%)]" />

      {/* Top Brand Bar */}
      <header className="relative h-14 px-4 sm:px-6 bg-[#0A0E17]/90 border-b border-white/[0.08] backdrop-blur-xl flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-red-500/25 to-red-600/10 border border-red-500/40 flex items-center justify-center text-red-400 shadow-[0_0_20px_rgba(239,68,68,0.3)]">
            <ShieldPlus className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-black tracking-[0.14em] text-white">RESCUEWAY</span>
            <span className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.07] text-[10px] font-semibold tracking-wider uppercase text-slate-400">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  socketConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              {socketConnected ? 'Live Tactical HUD' : 'Standby'}
            </span>
          </div>
        </div>
      </header>

      {/* Top-Right Role Pill */}
      <RoleSwitcher />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] px-4 py-2.5 rounded-2xl bg-[#111827]/95 border border-orange-500/40 text-xs font-semibold text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-xl flex items-center justify-between gap-3">
          <span className="leading-snug">{toastMessage}</span>
          <button
            onClick={dismissToast}
            className="text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Operational Viewport */}
      <main className="relative z-10 flex-1 flex items-stretch justify-center p-0 sm:p-4 lg:p-5 overflow-hidden">
        <div className="w-full max-w-5xl h-[calc(100dvh-3.5rem)] sm:h-[calc(100dvh-5.5rem)] sm:rounded-3xl sm:border sm:border-white/[0.09] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.06)] bg-[#0A0E17]">
          {activeRole === 'CITIZEN' && <CitizenView />}
          {activeRole === 'DRIVER' && <DriverView />}
          {activeRole === 'COMMUTER' && <CommuterView />}
          {activeRole === 'POLICE' && <PoliceView />}
          {activeRole === 'HOSPITAL' && <HospitalView />}
        </div>
      </main>

      {/* Collapsible Bottom-Left Live Telemetry Pill */}
      <DemoSimulator />

      {/* Auth / Registration Modal */}
      <OnboardingFlow />
    </div>
  );
};

export function App() {
  return (
    <EmergencyProvider>
      <RescueWayShell />
    </EmergencyProvider>
  );
}

export default App;
