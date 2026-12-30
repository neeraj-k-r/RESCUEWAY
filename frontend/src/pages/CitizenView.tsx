import React from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  Bike,
  Car,
  CheckCircle2,
  Flame,
  LocateFixed,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Siren,
  Star,
  UserPlus,
} from 'lucide-react';
import { BottomNav } from '../components/BottomNav';
import { TacticalMap } from '../components/TacticalMap';
import { useEmergency } from '../context/EmergencyContext';
import type { IncidentTag } from '../types/emergency';

const INCIDENT_TAGS: { tag: IncidentTag; icon: React.ReactNode }[] = [
  { tag: 'Vehicle Crash', icon: <Car className="w-3.5 h-3.5" /> },
  { tag: 'Pedestrian / Bike', icon: <Bike className="w-3.5 h-3.5" /> },
  { tag: 'Medical Trauma', icon: <Activity className="w-3.5 h-3.5" /> },
  { tag: 'Fire / Hazard', icon: <Flame className="w-3.5 h-3.5" /> },
];

const TIMELINE_STEPS = [
  { key: 'REPORTED', label: 'Reported' },
  { key: 'ACCEPTED', label: 'Ambulance Dispatched' },
  { key: 'EN_ROUTE', label: 'En Route' },
  { key: 'PATIENT_PICKED', label: 'Patient Picked Up' },
  { key: 'COMPLETED', label: 'Hospital Arrival' },
];

function formatEta(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CitizenView: React.FC = () => {
  const {
    user,
    userLocation,
    isGpsLocked,
    gpsAccuracyMeters,
    citizenTab,
    setCitizenTab,
    incident,
    selectedTag,
    setSelectedTag,
    ambulances,
    activeAmbulance,
    hospital,
    hospitals,
    trafficAlerts,
    reportAccident,
    notify,
    setShowOnboarding,
  } = useEmergency();

  const activeStepIndex = (() => {
    switch (incident?.status) {
      case 'REPORTED':
        return 0;
      case 'ACCEPTED':
        return 2;
      case 'PATIENT_PICKED':
        return 3;
      case 'COMPLETED':
        return 4;
      default:
        return -1;
    }
  })();

  const renderReportTab = () => (
    <div className="relative flex-1 flex flex-col overflow-hidden">
      <div className="relative flex-1 min-h-[260px]">
        <TacticalMap
          center={userLocation}
          userLocation={userLocation}
          accidentLocation={incident ? incident.location : null}
          ambulances={ambulances}
          hospital={hospital}
          hospitals={hospitals}
        />

        <div className="absolute top-3 left-3 right-14 sm:right-auto sm:w-80">
          <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-[#111827]/90 border border-white/[0.08] backdrop-blur-xl shadow-xl">
            <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-wider uppercase text-slate-400">
                {isGpsLocked
                  ? `Live GPS (±${gpsAccuracyMeters ?? 10}m)`
                  : 'Default Map Center (Enable GPS)'}
              </p>
              <p className="text-xs font-mono-hud font-semibold text-slate-100 truncate">
                {userLocation.lat.toFixed(5)}, {userLocation.lng.toFixed(5)}
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => notify('GPS Coordinates Synced')}
          className="absolute bottom-4 right-4 w-10 h-10 rounded-full bg-[#111827]/90 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white shadow-lg cursor-pointer"
          title="Re-center GPS"
        >
          <LocateFixed className="w-4 h-4" />
        </button>
      </div>

      <div className="bg-[#111827] border-t border-white/[0.08] px-4 pt-4 pb-3 space-y-3.5">
        <button
          onClick={() => {
            reportAccident(selectedTag).catch((err) => notify((err as Error).message));
          }}
          className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-red-600 to-red-500 text-white shadow-[0_0_32px_rgba(239,68,68,0.45)] hover:shadow-[0_0_42px_rgba(239,68,68,0.65)] active:scale-[0.99] transition flex flex-col items-center justify-center gap-0.5 cursor-pointer animate-sos-pulse"
        >
          <div className="flex items-center gap-2">
            <Siren className="w-5 h-5" />
            <span className="text-base font-extrabold tracking-wide">REPORT ACCIDENT</span>
          </div>
          <span className="text-[11px] font-semibold tracking-wider text-red-100/90 uppercase">
            Tap to Dispatch Nearest Ambulance
          </span>
        </button>

        <div>
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
            Incident quick tags:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {INCIDENT_TAGS.map(({ tag, icon }) => {
              const selected = selectedTag === tag;
              return (
                <button
                  key={tag}
                  onClick={() => setSelectedTag(tag)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    selected
                      ? 'bg-red-500/15 border-red-500/50 text-red-200'
                      : 'bg-[#161E2E] border-white/[0.08] text-slate-300 hover:border-white/20'
                  }`}
                >
                  <span className={selected ? 'text-red-400' : 'text-slate-400'}>{icon}</span>
                  <span className="truncate">{tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs">
          <span className="text-slate-400">Nearby verified ambulances (15km):</span>
          <span className="flex items-center gap-1.5 font-semibold text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            {ambulances.length} active in area
          </span>
        </div>
      </div>
    </div>
  );

  const renderLiveMapTab = () => {
    if (!incident) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#0A0E17]">
          <Siren className="w-10 h-10 text-slate-600 mb-3" />
          <p className="text-sm font-bold text-slate-200">No Active SOS Incident</p>
          <p className="text-xs text-slate-400 mt-1 max-w-xs">
            Report an accident from the Report tab to track live ambulance dispatch and corridor clearance.
          </p>
          <button
            onClick={() => setCitizenTab('report')}
            className="mt-4 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
          >
            Go to SOS Reporting
          </button>
        </div>
      );
    }

    const polylines = [
      ...(incident.routeToAccident.length >= 2
        ? [{ path: incident.routeToAccident, color: '#F97316', glow: true }]
        : []),
      ...(incident.routeToHospital.length >= 2
        ? [{ path: incident.routeToHospital, color: '#10B981', glow: true }]
        : []),
    ];

    return (
      <div className="relative flex-1 flex flex-col overflow-y-auto">
        <div className="px-4 py-3 bg-[#111827] border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
              <span className="font-mono-hud text-xs font-bold tracking-wider text-red-400">
                INCIDENT #{incident.code}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {incident.tag} • {incident.address}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-orange-500/15 border border-orange-500/40 text-orange-300">
            {incident.status.replace('_', ' ')}
          </span>
        </div>

        <div className="relative h-56 shrink-0">
          <TacticalMap
            center={incident.location}
            routePolylines={polylines}
            accidentLocation={incident.location}
            userLocation={userLocation}
            ambulances={ambulances}
            hospital={hospital}
            hospitals={hospitals}
          />
        </div>

        <div className="p-4 space-y-3 bg-[#0A0E17]">
          <div className="p-3.5 rounded-2xl bg-[#161E2E] border border-white/[0.08] flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Estimated Arrival
              </p>
              <p className="font-mono-hud text-3xl font-extrabold text-orange-400 mt-0.5">
                {formatEta(incident.etaSeconds)}
              </p>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/30 text-orange-300 text-xs font-bold">
                <Ambulance className="w-3.5 h-3.5" />{' '}
                {activeAmbulance ? activeAmbulance.callsign : 'MATCHING'}
              </span>
              <p className="text-[11px] text-slate-400 mt-1">
                {activeAmbulance ? `${activeAmbulance.type} Unit` : 'Searching nearby units'}
              </p>
            </div>
          </div>

          {activeAmbulance && (
            <div className="p-3.5 rounded-2xl bg-[#161E2E] border border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-orange-500/20 border border-orange-500/40 flex items-center justify-center text-orange-300 font-bold text-sm shrink-0">
                  {activeAmbulance.driverName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-slate-100 truncate">
                      {activeAmbulance.driverName}
                    </p>
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-amber-400 font-semibold">
                      <Star className="w-3 h-3 fill-amber-400" /> {activeAmbulance.rating}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 font-mono-hud">
                    {activeAmbulance.plateNumber}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => notify(`Calling ${activeAmbulance.driverName}...`)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/25 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" /> Call
                </button>
                <button
                  onClick={() => notify('Status ping sent to Ambulance')}
                  className="p-2 rounded-xl bg-slate-800 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className="p-3.5 rounded-2xl bg-emerald-500/[0.07] border border-emerald-500/25 space-y-2">
            {[
              { label: 'Traffic Police notified', active: incident.policeNotified },
              { label: 'Hospital notified', active: incident.hospitalNotified },
              { label: 'Vehicles ahead alerted', active: incident.vehiclesAlerted },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2 text-xs">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    item.active ? 'text-emerald-400' : 'text-slate-600'
                  }`}
                />
                <span className={item.active ? 'text-emerald-200 font-medium' : 'text-slate-500'}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>

          <div className="p-3.5 rounded-2xl bg-[#161E2E] border border-white/[0.08]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Dispatch Timeline
            </p>
            <div className="flex items-start justify-between gap-1">
              {TIMELINE_STEPS.map((step, idx) => {
                const done = activeStepIndex >= idx;
                const current = activeStepIndex === idx;
                return (
                  <div key={step.key} className="flex-1 flex flex-col items-center text-center">
                    <div className="w-full flex items-center">
                      <div
                        className={`h-0.5 flex-1 ${
                          idx === 0
                            ? 'bg-transparent'
                            : done
                              ? 'bg-emerald-400'
                              : 'bg-slate-700'
                        }`}
                      />
                      <div
                        className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 ${
                          current
                            ? 'bg-orange-500 border-orange-200 shadow-[0_0_10px_rgba(249,115,22,0.8)]'
                            : done
                              ? 'bg-emerald-400 border-emerald-200'
                              : 'bg-slate-800 border-slate-600'
                        }`}
                      />
                      <div
                        className={`h-0.5 flex-1 ${
                          idx === TIMELINE_STEPS.length - 1
                            ? 'bg-transparent'
                            : activeStepIndex > idx
                              ? 'bg-emerald-400'
                              : 'bg-slate-700'
                        }`}
                      />
                    </div>
                    <span
                      className={`mt-1.5 text-[10px] leading-tight font-semibold ${
                        current
                          ? 'text-orange-300'
                          : done
                            ? 'text-emerald-300'
                            : 'text-slate-500'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderAlertsTab = () => (
    <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0A0E17]">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
          Live Traffic Clearance Alerts
        </h2>
        <span className="text-xs text-slate-400">Real-Time</span>
      </div>
      {trafficAlerts.length === 0 ? (
        <div className="p-6 rounded-2xl bg-[#161E2E] border border-white/[0.08] text-center text-xs text-slate-400">
          No active emergency traffic alerts in your corridor.
        </div>
      ) : (
        trafficAlerts.map((alert) => (
          <div
            key={alert.id}
            className={`p-3.5 rounded-2xl border ${
              alert.severity === 'CRITICAL'
                ? 'bg-red-500/10 border-red-500/35'
                : alert.severity === 'WARNING'
                  ? 'bg-orange-500/10 border-orange-500/35'
                  : 'bg-emerald-500/10 border-emerald-500/30'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                <p className="text-sm font-bold text-slate-100">{alert.title}</p>
              </div>
              <span className="text-[11px] text-slate-400 shrink-0">{alert.timestamp}</span>
            </div>
            <p className="text-xs text-slate-300 mt-1.5">{alert.corridor}</p>
          </div>
        ))
      )}
    </div>
  );

  const renderProfileTab = () => (
    <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0A0E17]">
      {user ? (
        <>
          <div className="p-4 rounded-2xl bg-[#161E2E] border border-white/[0.08] flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-blue-300 font-bold text-lg">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-base font-bold text-slate-100 truncate">{user.name}</p>
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              </div>
              <p className="text-xs text-slate-400 font-mono-hud">{user.phone}</p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#161E2E] border border-white/[0.08] space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Account Role</span>
              <span className="font-semibold text-blue-300">{user.role}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Commuter Yield Alerts</span>
              <span className="font-semibold text-emerald-400">
                {user.commuterMode ? 'Enabled' : 'Disabled'}
              </span>
            </div>
          </div>
        </>
      ) : (
        <div className="p-6 rounded-2xl bg-[#161E2E] border border-white/[0.08] text-center space-y-3">
          <p className="text-sm font-bold text-slate-100">Not Signed In</p>
          <p className="text-xs text-slate-400">
            Sign in or create an account to report emergencies and receive real-time alerts.
          </p>
        </div>
      )}

      <button
        onClick={() => setShowOnboarding(true)}
        className="w-full py-3 px-4 rounded-xl bg-blue-600/20 border border-blue-500/40 text-blue-300 text-xs font-bold flex items-center justify-center gap-2 hover:bg-blue-600/30 cursor-pointer"
      >
        <UserPlus className="w-4 h-4" />
        {user ? 'Switch Account / Register' : 'Sign In / Register'}
      </button>
    </div>
  );

  return (
    <div className="h-full flex flex-col bg-[#0A0E17]">
      {citizenTab === 'report' && renderReportTab()}
      {citizenTab === 'live_map' && renderLiveMapTab()}
      {citizenTab === 'alerts' && renderAlertsTab()}
      {citizenTab === 'profile' && renderProfileTab()}
      <BottomNav />
    </div>
  );
};
