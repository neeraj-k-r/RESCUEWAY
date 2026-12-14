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
  const { activeRole, toastMessage, dismissToast } = useEmergency();

  return (
    <div className="min-h-screen w-full bg-[#0A0E17] text-slate-100 flex flex-col">
      {/* Top Brand Bar */}
      <header className="h-14 px-4 bg-[#0A0E17]/95 border-b border-white/[0.08] flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400 shadow-[0_0_16px_rgba(239,68,68,0.3)]">
            <ShieldPlus className="w-4 h-4" />
          </div>
          <div>
            <span className="text-sm font-black tracking-wider text-white">RESCUEWAY</span>
            <span className="hidden md:inline-block ml-2 text-[11px] font-semibold text-slate-400">
              Emergency Dispatch &amp; Traffic Clearance HUD
            </span>
          </div>
        </div>
      </header>

      {/* Discreet Top-Right Role Switcher */}
      <RoleSwitcher />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] px-4 py-2.5 rounded-xl bg-[#161E2E]/95 border border-orange-500/40 text-xs font-semibold text-slate-100 shadow-2xl backdrop-blur-xl flex items-center justify-between gap-3">
          <span>{toastMessage}</span>
          <button
            onClick={dismissToast}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Operational Viewport (Responsive Mobile/Tablet/Desktop Tactical Frame) */}
      <main className="flex-1 flex items-stretch justify-center p-0 sm:p-4 overflow-hidden">
        <div className="w-full max-w-5xl h-[calc(100vh-3.5rem)] sm:h-[calc(100vh-5.5rem)] sm:rounded-3xl sm:border sm:border-white/[0.08] overflow-hidden shadow-[0_20px_70px_rgba(0,0,0,0.75)] bg-[#0A0E17]">
          {activeRole === 'CITIZEN' && <CitizenView />}
          {activeRole === 'DRIVER' && <DriverView />}
          {activeRole === 'COMMUTER' && <CommuterView />}
          {activeRole === 'POLICE' && <PoliceView />}
          {activeRole === 'HOSPITAL' && <HospitalView />}
        </div>
      </main>

      {/* Collapsible Bottom-Left Demo Simulator */}
      <DemoSimulator />

      {/* Registration & Onboarding Modal */}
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
