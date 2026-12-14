import React, { useState } from 'react';
import {
  AlertCircle,
  Ambulance,
  ArrowLeft,
  Building2,
  ShieldAlert,
  ShieldPlus,
  User,
  X,
} from 'lucide-react';
import { useEmergency } from '../context/EmergencyContext';

type AuthMode = 'LOGIN' | 'REGISTER_ROLE' | 'REGISTER_FORM';
type RegisterRole = 'CITIZEN' | 'DRIVER' | 'POLICE' | 'HOSPITAL';

export const OnboardingFlow: React.FC = () => {
  const {
    showOnboarding,
    setShowOnboarding,
    loginUser,
    registerCitizenUser,
    registerDriverUser,
    registerAuthorityUser,
  } = useEmergency();

  const [mode, setMode] = useState<AuthMode>('LOGIN');
  const [selectedRole, setSelectedRole] = useState<RegisterRole>('CITIZEN');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Common auth fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Citizen
  const [commuterMode, setCommuterMode] = useState(true);

  // Driver
  const [licenseNumber, setLicenseNumber] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [ambulanceType, setAmbulanceType] = useState<'ALS' | 'BLS'>('ALS');

  // Hospital
  const [hospitalName, setHospitalName] = useState('');
  const [availableBeds, setAvailableBeds] = useState(12);

  if (!showOnboarding) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await loginUser(phone.trim(), password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (selectedRole === 'CITIZEN') {
        await registerCitizenUser({
          name: name.trim(),
          phone: phone.trim(),
          password,
          commuterMode,
        });
      } else if (selectedRole === 'DRIVER') {
        await registerDriverUser({
          name: name.trim(),
          phone: phone.trim(),
          password,
          plateNumber: plateNumber.trim(),
          ambulanceType,
          licenseNumber: licenseNumber.trim(),
        });
      } else {
        await registerAuthorityUser({
          name: name.trim(),
          phone: phone.trim(),
          password,
          role: selectedRole,
          hospitalName: selectedRole === 'HOSPITAL' ? hospitalName.trim() : undefined,
          availableBeds: selectedRole === 'HOSPITAL' ? availableBeds : undefined,
        });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0A0E17]/90 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-3xl bg-[#111827] border border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Top Modal Bar */}
        <div className="px-5 py-3.5 bg-[#161E2E] border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            {mode === 'REGISTER_FORM' && (
              <button
                onClick={() => setMode('REGISTER_ROLE')}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="flex items-center gap-2">
              <ShieldPlus className="w-4 h-4 text-red-400" />
              <span className="text-xs font-mono-hud font-bold tracking-wider uppercase text-slate-200">
                RESCUEWAY AUTHENTICATION
              </span>
            </div>
          </div>
          <button
            onClick={() => setShowOnboarding(false)}
            className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 border-b border-white/[0.08] bg-[#0A0E17]/60 text-xs font-bold">
          <button
            onClick={() => {
              setError(null);
              setMode('LOGIN');
            }}
            className={`py-3 transition cursor-pointer ${
              mode === 'LOGIN'
                ? 'text-white border-b-2 border-red-500 bg-[#111827]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sign In
          </button>
          <button
            onClick={() => {
              setError(null);
              setMode('REGISTER_ROLE');
            }}
            className={`py-3 transition cursor-pointer ${
              mode !== 'LOGIN'
                ? 'text-white border-b-2 border-red-500 bg-[#111827]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="mx-5 mt-4 p-3 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center gap-2 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* LOGIN FORM */}
        {mode === 'LOGIN' && (
          <form onSubmit={handleLogin} className="p-5 space-y-3.5 text-xs">
            <div>
              <label className="text-slate-400 font-semibold block mb-1">Phone Number</label>
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98452 10321"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100 font-mono-hud focus:outline-none focus:border-red-500"
              />
            </div>

            <div>
              <label className="text-slate-400 font-semibold block mb-1">Password</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100 focus:outline-none focus:border-red-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-extrabold text-xs tracking-wider uppercase cursor-pointer"
            >
              {submitting ? 'SIGNING IN...' : 'SIGN IN TO RESCUEWAY'}
            </button>
          </form>
        )}

        {/* REGISTER STEP 1: ROLE SELECTION */}
        {mode === 'REGISTER_ROLE' && (
          <div className="p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-100 text-center">
              Select Account Role
            </h2>

            <div className="grid grid-cols-1 gap-2.5">
              {[
                {
                  role: 'CITIZEN' as const,
                  title: 'Local Citizen / Pedestrian',
                  desc: 'Report accidents & receive commuter yield alerts',
                  icon: <User className="w-4 h-4 text-blue-400" />,
                },
                {
                  role: 'DRIVER' as const,
                  title: 'Ambulance Driver / Operator',
                  desc: 'Receive dispatch requests & navigate corridors',
                  icon: <Ambulance className="w-4 h-4 text-orange-400" />,
                },
                {
                  role: 'POLICE' as const,
                  title: 'Traffic Police Authority',
                  desc: 'Clear green corridor junctions in real time',
                  icon: <ShieldAlert className="w-4 h-4 text-emerald-400" />,
                },
                {
                  role: 'HOSPITAL' as const,
                  title: 'Hospital Emergency Ward',
                  desc: 'Manage bed availability & incoming trauma intake',
                  icon: <Building2 className="w-4 h-4 text-blue-300" />,
                },
              ].map((opt) => (
                <button
                  key={opt.role}
                  type="button"
                  onClick={() => setSelectedRole(opt.role)}
                  className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                    selectedRole === opt.role
                      ? 'bg-red-500/15 border-red-500/50'
                      : 'bg-[#161E2E] border-white/[0.08] hover:border-white/20'
                  }`}
                >
                  <div className="mt-0.5">{opt.icon}</div>
                  <div>
                    <p className="text-xs font-bold text-slate-100">{opt.title}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMode('REGISTER_FORM')}
              className="w-full py-3 rounded-xl bg-slate-100 hover:bg-white text-slate-950 font-extrabold text-xs tracking-wider uppercase cursor-pointer"
            >
              CONTINUE REGISTRATION
            </button>
          </div>
        )}

        {/* REGISTER STEP 2: ROLE FORM */}
        {mode === 'REGISTER_FORM' && (
          <form onSubmit={handleRegister} className="p-5 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 font-semibold block mb-1">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100"
                />
              </div>
              <div>
                <label className="text-slate-400 font-semibold block mb-1">Phone Number</label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100 font-mono-hud"
                />
              </div>
            </div>

            <div>
              <label className="text-slate-400 font-semibold block mb-1">
                Password (min 6 chars)
              </label>
              <input
                required
                minLength={6}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100"
              />
            </div>

            {selectedRole === 'CITIZEN' && (
              <div className="p-3 rounded-xl bg-[#161E2E] border border-white/[0.08] flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-100">Commuter Mode</p>
                  <p className="text-[11px] text-slate-400">Receive yield alerts when driving</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCommuterMode((v) => !v)}
                  className={`w-10 h-5 rounded-full p-0.5 transition cursor-pointer ${
                    commuterMode ? 'bg-blue-500' : 'bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white transition-transform ${
                      commuterMode ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )}

            {selectedRole === 'DRIVER' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-slate-400 font-semibold block mb-1">
                      License Number
                    </label>
                    <input
                      required
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100 font-mono-hud"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 font-semibold block mb-1">
                      Ambulance Plate No
                    </label>
                    <input
                      required
                      value={plateNumber}
                      onChange={(e) => setPlateNumber(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100 font-mono-hud"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-slate-400 font-semibold block mb-1">
                    Ambulance Type
                  </label>
                  <select
                    value={ambulanceType}
                    onChange={(e) => setAmbulanceType(e.target.value as 'ALS' | 'BLS')}
                    className="w-full px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100"
                  >
                    <option value="ALS">ALS (Advanced Life Support)</option>
                    <option value="BLS">BLS (Basic Life Support)</option>
                  </select>
                </div>
              </>
            )}

            {selectedRole === 'HOSPITAL' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-slate-400 font-semibold block mb-1">
                    Hospital Name
                  </label>
                  <input
                    required
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-slate-400 font-semibold block mb-1">
                    Available Beds
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={availableBeds}
                    onChange={(e) => setAvailableBeds(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-[#0A0E17] border border-white/10 text-slate-100 font-mono-hud"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs tracking-wider uppercase cursor-pointer"
            >
              {submitting ? 'CREATING ACCOUNT...' : `REGISTER AS ${selectedRole}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
