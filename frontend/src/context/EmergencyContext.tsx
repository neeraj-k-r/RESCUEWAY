import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { MAP_DEFAULT_CENTER } from '../constants/mapStyles';
import { getApiBaseUrl, rescueApi } from '../services/api';
import type {
  AmbulanceUnit,
  CitizenNavTab,
  HospitalFacility,
  Incident,
  IncidentTag,
  LatLng,
  TrafficAlert,
  TrafficJunction,
  UserProfile,
  UserRole,
} from '../types/emergency';

export interface CommuterYieldAlert {
  incidentId: string;
  incidentCode: string;
  ambulancePlate: string;
  distanceMeters: number;
}

interface EmergencyContextValue {
  user: UserProfile | null;
  activeRole: UserRole;
  setActiveRole: (role: UserRole) => void;
  citizenTab: CitizenNavTab;
  setCitizenTab: (tab: CitizenNavTab) => void;
  userLocation: LatLng;
  isGpsLocked: boolean;
  gpsAccuracyMeters: number | null;
  incident: Incident | null;
  selectedTag: IncidentTag;
  setSelectedTag: (tag: IncidentTag) => void;
  ambulances: AmbulanceUnit[];
  activeAmbulance: AmbulanceUnit | null;
  junctions: TrafficJunction[];
  hospital: HospitalFacility | null;
  hospitals: HospitalFacility[];
  trafficAlerts: TrafficAlert[];
  commuterYieldAlert: CommuterYieldAlert | null;
  commuterDistanceMeters: number;
  socketConnected: boolean;
  authToken: string | null;
  showOnboarding: boolean;
  setShowOnboarding: (open: boolean) => void;
  toastMessage: string | null;
  dismissToast: () => void;
  notify: (msg: string) => void;
  loginUser: (phone: string, password: string) => Promise<void>;
  registerCitizenUser: (payload: {
    name: string;
    phone: string;
    password: string;
    commuterMode: boolean;
  }) => Promise<void>;
  registerDriverUser: (payload: {
    name: string;
    phone: string;
    password: string;
    plateNumber: string;
    ambulanceType: 'ALS' | 'BLS';
    licenseNumber: string;
  }) => Promise<void>;
  registerAuthorityUser: (payload: {
    name: string;
    phone: string;
    password: string;
    role: 'POLICE' | 'HOSPITAL';
    hospitalName?: string;
    availableBeds?: number;
  }) => Promise<void>;
  logout: () => void;
  refreshLiveState: () => Promise<void>;
  reportAccident: (tag?: IncidentTag) => Promise<void>;
  acceptDispatch: (incidentId?: string) => Promise<void>;
  markPatientPicked: (selectedHospital?: HospitalFacility) => Promise<void>;
  completeTrip: () => Promise<void>;
  clearJunction: (id: string) => Promise<void>;
  toggleHospitalStandby: () => Promise<void>;
  updateHospitalBeds: (delta: number) => Promise<void>;
  toggleDriverOnline: () => Promise<void>;
  acknowledgeYield: () => void;
}

const EmergencyContext = createContext<EmergencyContextValue | undefined>(undefined);

const STORAGE_TOKEN_KEY = 'rescueway_token';
const STORAGE_USER_KEY = 'rescueway_user';

export const EmergencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authToken, setAuthToken] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_TOKEN_KEY)
  );
  const [user, setUser] = useState<UserProfile | null>(() => {
    const raw = localStorage.getItem(STORAGE_USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  });
  const [activeRole, setActiveRoleState] = useState<UserRole>(() => user?.role ?? 'CITIZEN');

  const setActiveRole = useCallback(
    (role: UserRole) => {
      if (!user) return;
      if (user.role === 'CITIZEN' && user.commuterMode && (role === 'CITIZEN' || role === 'COMMUTER')) {
        setActiveRoleState(role);
        return;
      }
      setActiveRoleState(user.role);
    },
    [user]
  );

  // Always enforce that activeRole matches the signed-in user's role
  useEffect(() => {
    if (!user) {
      setActiveRoleState('CITIZEN');
      return;
    }
    if (user.role === 'CITIZEN' && user.commuterMode) {
      if (activeRole !== 'CITIZEN' && activeRole !== 'COMMUTER') {
        setActiveRoleState('CITIZEN');
      }
    } else if (activeRole !== user.role) {
      setActiveRoleState(user.role);
    }
  }, [activeRole, user]);
  const [citizenTab, setCitizenTab] = useState<CitizenNavTab>('report');
  const [userLocation, setUserLocation] = useState<LatLng>(MAP_DEFAULT_CENTER);
  const [isGpsLocked, setIsGpsLocked] = useState<boolean>(false);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [selectedTag, setSelectedTag] = useState<IncidentTag>('Vehicle Crash');
  const [incident, setIncident] = useState<Incident | null>(null);
  const [ambulances, setAmbulances] = useState<AmbulanceUnit[]>([]);
  const [junctions, setJunctions] = useState<TrafficJunction[]>([]);
  const [hospitals, setHospitals] = useState<HospitalFacility[]>([]);
  const hospital = hospitals[0] ?? null;
  const [trafficAlerts, setTrafficAlerts] = useState<TrafficAlert[]>([]);
  const [commuterYieldAlert, setCommuterYieldAlert] = useState<CommuterYieldAlert | null>(null);
  const [socketConnected, setSocketConnected] = useState<boolean>(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !localStorage.getItem(STORAGE_TOKEN_KEY));
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const dismissToast = useCallback(() => {
    setToastMessage(null);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const persistSession = useCallback((token: string, profile: UserProfile) => {
    localStorage.setItem(STORAGE_TOKEN_KEY, token);
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(profile));
    setAuthToken(token);
    setUser(profile);
    setActiveRoleState(profile.role);
    setShowOnboarding(false);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    setAuthToken(null);
    setUser(null);
    setIncident(null);
    setJunctions([]);
    setTrafficAlerts([]);
    setCommuterYieldAlert(null);
    setShowOnboarding(true);
    notify('Signed out of RescueWay');
  }, [notify]);

  const refreshLiveState = useCallback(async () => {
    try {
      const nearby = await rescueApi.getNearby(userLocation.lat, userLocation.lng, 50);
      setAmbulances(
        nearby.ambulances.map((a, idx) => {
          const isSelfDriver = user && user.role === 'DRIVER' && a.driver_id === user.id;
          return {
            id: a.id,
            callsign: `AMB-${String(idx + 1).padStart(2, '0')}`,
            driverName: a.driver_name,
            driverId: a.driver_id,
            plateNumber: a.plate_number,
            type: a.ambulance_type,
            rating: 4.9,
            phone: '',
            location: isSelfDriver
              ? userLocation
              : { lat: Number(a.lat), lng: Number(a.lng) },
            status: a.status === 'BUSY' ? 'TRANSPORTING' : a.status,
          };
        })
      );

      setHospitals(
        nearby.hospitals.map((h) => ({
          id: h.id,
          name: h.name,
          address: h.address,
          phone: h.phone,
          distanceMeters: h.distance_meters !== undefined ? Number(h.distance_meters) : undefined,
          isPartner: h.is_partner ?? false,
          availableBeds: h.available_beds,
          location: { lat: Number(h.lat), lng: Number(h.lng) },
          icuBed:
            h.available_beds !== null
              ? `${h.available_beds} Beds Available`
              : 'Emergency Care Unit',
          bedStatus:
            h.available_beds === null || h.available_beds > 0 ? 'AVAILABLE' : 'OCCUPIED',
          traumaTeam: h.is_partner ? 'RescueWay Partner Team' : 'Hospital ER',
          teamStatus: h.is_open ? 'ASSEMBLED' : 'ON_CALL',
          standbyAtBay: h.is_open,
        }))
      );

      if (authToken) {
        const activeRes = await rescueApi.getActiveIncidents(authToken);
        if (activeRes.incidents.length > 0) {
          const row = activeRes.incidents[0];
          setIncident({
            id: row.id,
            code: row.incident_code,
            tag: (row.incident_type as IncidentTag) || 'Vehicle Crash',
            address: `${row.lat.toFixed(4)}, ${row.lng.toFixed(4)}`,
            location: { lat: row.lat, lng: row.lng },
            status: row.status,
            etaSeconds: 180,
            distanceKm: row.distance_km ?? undefined,
            reportedAt: new Date(row.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            patientSummary: `${row.severity} • ${row.incident_type} (${row.witness_count} report${row.witness_count > 1 ? 's' : ''})`,
            assignedAmbulanceId: row.ambulance_id ?? '',
            hospitalId: row.hospital_id ?? '',
            hospitalName: row.hospital_name ?? undefined,
            hospitalLocation:
              row.hospital_lat !== null && row.hospital_lng !== null
                ? { lat: row.hospital_lat, lng: row.hospital_lng }
                : undefined,
            policeNotified: row.status !== 'REPORTED',
            hospitalNotified: row.status === 'PATIENT_PICKED',
            vehiclesAlerted: row.status !== 'REPORTED',
            routeToAccident: row.status === 'ACCEPTED' ? row.route_coordinates : [],
            routeToHospital: row.status === 'PATIENT_PICKED' ? row.route_coordinates : [],
          });

          // Populate Traffic Alerts tab from active incident
          if (row.status === 'ACCEPTED' || row.status === 'PATIENT_PICKED') {
            setTrafficAlerts([
              {
                id: `active-${row.id}`,
                title:
                  row.status === 'PATIENT_PICKED'
                    ? `Green Corridor Active • ${row.plate_number ?? 'Ambulance'} → ${row.hospital_name ?? 'Hospital'}`
                    : `Ambulance Dispatched • ${row.plate_number ?? 'Ambulance'} En Route (#${row.incident_code})`,
                corridor: `${row.incident_type}${row.distance_km ? ` • ${row.distance_km} km corridor` : ''}`,
                distanceMeters: row.distance_km ? Math.round(row.distance_km * 1000) : 500,
                severity: 'CRITICAL',
                timestamp: 'Active now',
                active: true,
              },
            ]);
          } else {
            setTrafficAlerts([]);
          }
        } else {
          setIncident(null);
          setTrafficAlerts([]);
        }
      }
    } catch (err) {
      console.error('[refreshLiveState] Error:', err);
    }
  }, [authToken, userLocation.lat, userLocation.lng]);

  // Browser GPS tracking + emit location:update over Socket.io
  useEffect(() => {
    if (!('geolocation' in navigator)) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setIsGpsLocked(true);
        setGpsAccuracyMeters(Math.round(pos.coords.accuracy));

        // Keep the logged-in driver's own ambulance marker synced with their live GPS
        setAmbulances((prev) =>
          prev.map((a) =>
            user && user.role === 'DRIVER' && a.driverId === user.id
              ? { ...a, location: coords, heading: pos.coords.heading ?? a.heading ?? 0 }
              : a
          )
        );

        if (socketRef.current?.connected) {
          socketRef.current.emit('location:update', {
            lat: coords.lat,
            lng: coords.lng,
            heading: pos.coords.heading ?? 0,
          });
        }
      },
      () => {
        // Keep current map center if user denies GPS permission
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [user]);

  // Real-time Socket.io connection & initial DB hydration
  useEffect(() => {
    refreshLiveState();
  }, [refreshLiveState]);

  useEffect(() => {
    if (!authToken) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketConnected(false);
      return;
    }

    const socket = io(getApiBaseUrl(), {
      auth: { token: authToken },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('location:update', {
        lat: userLocation.lat,
        lng: userLocation.lng,
        heading: 0,
      });
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('emergency:dispatch_request', (payload: {
      incidentId: string;
      incidentCode: string;
      severity: string;
      incidentType: string;
      location: LatLng;
      distanceKm: number;
    }) => {
      setIncident({
        id: payload.incidentId,
        code: payload.incidentCode,
        tag: (payload.incidentType as IncidentTag) || 'Vehicle Crash',
        address: `${payload.location.lat.toFixed(4)}, ${payload.location.lng.toFixed(4)}`,
        location: payload.location,
        status: 'REPORTED',
        etaSeconds: Math.max(60, Math.round(payload.distanceKm * 90)),
        reportedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        patientSummary: `${payload.severity} • ${payload.incidentType}`,
        assignedAmbulanceId: '',
        hospitalId: '',
        policeNotified: false,
        hospitalNotified: false,
        vehiclesAlerted: false,
        routeToAccident: [],
        routeToHospital: [],
      });
      notify(`NEW DISPATCH REQUEST #${payload.incidentCode} (${payload.distanceKm} km away)`);
    });

    socket.on('incident:accepted', (payload: {
      incidentId: string;
      incidentCode: string;
      ambulance?: { id?: string; plateNumber?: string };
      route?: { coordinates?: LatLng[]; etaSeconds?: number };
    }) => {
      setIncident((prev) =>
        prev
          ? {
              ...prev,
              id: payload.incidentId,
              code: payload.incidentCode,
              status: 'ACCEPTED',
              assignedAmbulanceId: payload.ambulance?.id ?? prev.assignedAmbulanceId,
              etaSeconds: payload.route?.etaSeconds ?? prev.etaSeconds,
              policeNotified: true,
              vehiclesAlerted: true,
              routeToAccident: payload.route?.coordinates ?? prev.routeToAccident,
            }
          : prev
      );
      notify(`Dispatch Accepted • ${payload.ambulance?.plateNumber ?? 'Ambulance'} En Route`);
    });

    socket.on('incident:status_updated', (payload: {
      status: 'PATIENT_PICKED' | 'COMPLETED';
      hospital?: { id: string; name: string };
      route?: { coordinates?: LatLng[]; etaSeconds?: number };
    }) => {
      setIncident((prev) =>
        prev
          ? {
              ...prev,
              status: payload.status,
              hospitalId: payload.hospital?.id ?? prev.hospitalId,
              hospitalNotified: true,
              etaSeconds: payload.route?.etaSeconds ?? prev.etaSeconds,
              routeToHospital: payload.route?.coordinates ?? prev.routeToHospital,
            }
          : prev
      );
    });

    socket.on('incident:completed', () => {
      setIncident((prev) => (prev ? { ...prev, status: 'COMPLETED', etaSeconds: 0 } : prev));
      setCommuterYieldAlert(null);
      notify('Emergency Trip Completed');
      refreshLiveState();
    });

    socket.on('ambulance:location', (payload: { driverId: string; lat: number; lng: number; heading?: number }) => {
      setAmbulances((prev) => {
        const exists = prev.some((a) => a.driverId === payload.driverId);
        if (exists) {
          return prev.map((a) =>
            a.driverId === payload.driverId
              ? {
                  ...a,
                  location: { lat: payload.lat, lng: payload.lng },
                  heading: payload.heading ?? a.heading,
                }
              : a
          );
        }
        return [
          ...prev,
          {
            id: `live-${payload.driverId}`,
            callsign: `AMB-${String(prev.length + 1).padStart(2, '0')}`,
            driverName: 'Active Unit',
            driverId: payload.driverId,
            plateNumber: 'LIVE',
            type: 'ALS',
            rating: 4.9,
            phone: '',
            location: { lat: payload.lat, lng: payload.lng },
            heading: payload.heading ?? 0,
            status: 'DISPATCHED',
          },
        ];
      });
    });

    socket.on('traffic:corridor_alert', (payload: {
      incidentCode: string;
      status: string;
      ambulancePlateNumber: string;
      etaSeconds: number;
    }) => {
      setTrafficAlerts((prev) => [
        {
          id: `corridor-${Date.now()}`,
          title: `Green Corridor • ${payload.ambulancePlateNumber} (#${payload.incidentCode})`,
          corridor:
            payload.status === 'PATIENT_PICKED'
              ? 'Transporting Patient to Hospital • Please Keep Left Lane Clear'
              : 'Ambulance Dispatched to Crash Site • Keep Lane Clear',
          distanceMeters: 500,
          severity: 'CRITICAL',
          timestamp: 'Just now',
          active: true,
        },
        ...prev.filter((a) => !a.id.startsWith('active-')),
      ]);
    });

    socket.on('police:corridor_alert', (payload: {
      incidentId: string;
      incidentCode: string;
      ambulancePlateNumber: string;
      junctionEtaSeconds: number;
      distanceToRouteMeters: number;
      coordinates?: LatLng[];
    }) => {
      setTrafficAlerts((prev) => [
        {
          id: `alt-${Date.now()}`,
          title: `Green Corridor • ${payload.ambulancePlateNumber} (#${payload.incidentCode})`,
          corridor: `${payload.distanceToRouteMeters}m from your junction`,
          distanceMeters: payload.distanceToRouteMeters,
          severity: 'CRITICAL',
          timestamp: 'Just now',
          active: true,
        },
        ...prev,
      ]);
      setJunctions((prev) => [
        {
          id: `jnc-${Date.now()}`,
          name: `Sector Junction (${payload.incidentCode})`,
          intersection: `${payload.distanceToRouteMeters}m from corridor`,
          location: userLocation,
          status: 'CLEARING',
          etaSeconds: payload.junctionEtaSeconds,
          assignedUnit: payload.ambulancePlateNumber,
        },
        ...prev.slice(0, 4),
      ]);
      notify(`Green Corridor Alert: ${payload.ambulancePlateNumber} in ${payload.junctionEtaSeconds}s`);
    });

    socket.on('junction:cleared', (payload: { junctionName: string }) => {
      setJunctions((prev) =>
        prev.map((j) =>
          j.name === payload.junctionName ? { ...j, status: 'CLEARED', etaSeconds: 0 } : j
        )
      );
      notify(`Junction Cleared: ${payload.junctionName}`);
    });

    socket.on('commuter:yield_alert', (payload: CommuterYieldAlert) => {
      setCommuterYieldAlert(payload);
      setTrafficAlerts((prev) => [
        {
          id: `yield-${Date.now()}`,
          title: `YIELD ALERT • ${payload.ambulancePlate} (${payload.distanceMeters}m behind)`,
          corridor: 'Pull to the left and clear the lane immediately',
          distanceMeters: payload.distanceMeters,
          severity: 'CRITICAL',
          timestamp: 'Just now',
          active: true,
        },
        ...prev,
      ]);
      notify(`YIELD: Ambulance ${payload.ambulancePlate} ${payload.distanceMeters}m behind!`);
    });

    socket.on('commuter:yield_clear', () => {
      setCommuterYieldAlert(null);
      notify('Ambulance passed • Lane clear');
    });

    socket.on('hospital:incoming_patient', (payload: {
      incidentId: string;
      incidentCode: string;
      severity: string;
      incidentType: string;
      etaSeconds: number;
    }) => {
      setIncident((prev) => ({
        id: payload.incidentId,
        code: payload.incidentCode,
        tag: (payload.incidentType as IncidentTag) || 'Medical Trauma',
        address: prev?.address ?? 'Incoming Dispatch',
        location: prev?.location ?? userLocation,
        status: 'PATIENT_PICKED',
        etaSeconds: payload.etaSeconds,
        reportedAt: prev?.reportedAt ?? 'Now',
        patientSummary: `${payload.severity} • ${payload.incidentType}`,
        assignedAmbulanceId: prev?.assignedAmbulanceId ?? '',
        hospitalId: prev?.hospitalId ?? '',
        policeNotified: true,
        hospitalNotified: true,
        vehiclesAlerted: true,
        routeToAccident: prev?.routeToAccident ?? [],
        routeToHospital: prev?.routeToHospital ?? [],
      }));
      notify(`Incoming Patient #${payload.incidentCode} • ETA ${Math.ceil(payload.etaSeconds / 60)} mins`);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [authToken, notify, refreshLiveState, userLocation]);

  const activeAmbulance =
    ambulances.find((a) => a.driverId === user?.id) ??
    ambulances.find((a) => a.id === incident?.assignedAmbulanceId) ??
    ambulances[0] ??
    null;

  const loginUser = useCallback(
    async (phone: string, password: string) => {
      const res = await rescueApi.login({ phone, password });
      const u = res.user as {
        id: string;
        name: string;
        phone: string;
        role: UserRole;
        isOnline: boolean;
        commuterMode: boolean;
      };
      const amb = res.ambulance as { plate_number?: string; ambulance_type?: 'ALS' | 'BLS' } | undefined;
      persistSession(res.token, {
        id: u.id,
        name: u.name,
        phone: u.phone,
        role: u.role,
        otpVerified: true,
        commuterMode: u.commuterMode,
        liveLocationEnabled: true,
        isOnline: u.isOnline,
        plateNumber: amb?.plate_number,
        ambulanceType: amb?.ambulance_type,
        verified: true,
      });
      notify(`Signed in as ${u.name} (${u.role})`);
    },
    [notify, persistSession]
  );

  const registerCitizenUser = useCallback(
    async (payload: { name: string; phone: string; password: string; commuterMode: boolean }) => {
      const res = await rescueApi.registerCitizen({
        ...payload,
        lat: userLocation.lat,
        lng: userLocation.lng,
      });
      const u = res.user as { id: string; name: string; phone: string; role: UserRole };
      persistSession(res.token, {
        id: u.id,
        name: u.name,
        phone: u.phone,
        role: u.role,
        otpVerified: true,
        commuterMode: payload.commuterMode,
        liveLocationEnabled: true,
        isOnline: true,
        verified: true,
      });
      notify(`Welcome ${u.name} • Connected to RescueWay`);
    },
    [notify, persistSession, userLocation.lat, userLocation.lng]
  );

  const registerDriverUser = useCallback(
    async (payload: {
      name: string;
      phone: string;
      password: string;
      plateNumber: string;
      ambulanceType: 'ALS' | 'BLS';
      licenseNumber: string;
    }) => {
      const res = await rescueApi.registerDriver({
        ...payload,
        lat: userLocation.lat,
        lng: userLocation.lng,
      });
      const u = res.user as { id: string; name: string; phone: string; role: UserRole };
      persistSession(res.token, {
        id: u.id,
        name: u.name,
        phone: u.phone,
        role: u.role,
        otpVerified: true,
        liveLocationEnabled: true,
        isOnline: true,
        plateNumber: payload.plateNumber,
        ambulanceType: payload.ambulanceType,
        licenseNumber: payload.licenseNumber,
        verified: true,
      });
      notify(`Driver Verified & Online (${payload.plateNumber})`);
    },
    [notify, persistSession, userLocation.lat, userLocation.lng]
  );

  const registerAuthorityUser = useCallback(
    async (payload: {
      name: string;
      phone: string;
      password: string;
      role: 'POLICE' | 'HOSPITAL';
      hospitalName?: string;
      availableBeds?: number;
    }) => {
      const res = await rescueApi.registerAuthority({
        ...payload,
        lat: userLocation.lat,
        lng: userLocation.lng,
      });
      const u = res.user as { id: string; name: string; phone: string; role: UserRole };
      persistSession(res.token, {
        id: u.id,
        name: u.name,
        phone: u.phone,
        role: u.role,
        otpVerified: true,
        liveLocationEnabled: true,
        isOnline: true,
        verified: true,
      });
      notify(`${payload.role} Account Active`);
    },
    [notify, persistSession, userLocation.lat, userLocation.lng]
  );

  const reportAccident = useCallback(
    async (tag?: IncidentTag) => {
      if (!authToken) {
        setShowOnboarding(true);
        notify('Please sign in or register first to report an emergency');
        return;
      }
      const chosenTag = tag ?? selectedTag;
      setSelectedTag(chosenTag);

      const res = await rescueApi.reportIncident(authToken, {
        lat: userLocation.lat,
        lng: userLocation.lng,
        severity: 'CRITICAL',
        incidentType: chosenTag,
      });
      const row = res.incident as {
        id: string;
        incident_code: string;
        status: Incident['status'];
        lat: number;
        lng: number;
        witness_count: number;
      };
      setIncident({
        id: row.id,
        code: row.incident_code,
        tag: chosenTag,
        address: `${row.lat.toFixed(4)}, ${row.lng.toFixed(4)}`,
        location: { lat: row.lat, lng: row.lng },
        status: row.status,
        etaSeconds: 180,
        reportedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        patientSummary: `CRITICAL • ${chosenTag} (${row.witness_count} witness)`,
        assignedAmbulanceId: '',
        hospitalId: '',
        policeNotified: false,
        hospitalNotified: false,
        vehiclesAlerted: false,
        routeToAccident: [],
        routeToHospital: [],
      });
      setCitizenTab('live_map');
      notify(
        res.merged
          ? `Merged with active incident #${row.incident_code}`
          : `SOS #${row.incident_code} Dispatched to nearest ambulances`
      );
    },
    [authToken, notify, selectedTag, userLocation.lat, userLocation.lng]
  );

  const acceptDispatch = useCallback(
    async (incidentId?: string) => {
      if (!authToken) return;
      const targetId = incidentId ?? incident?.id;
      if (!targetId) return;
      const res = await rescueApi.acceptIncident(authToken, targetId);
      setIncident((prev) =>
        prev
          ? {
              ...prev,
              status: 'ACCEPTED',
              etaSeconds: res.route.etaSeconds,
              distanceKm: res.route.distanceKm,
              roadCondition: res.route.roadCondition,
              roadConditionLabel: res.route.roadConditionLabel,
              routeToAccident: res.route.coordinates,
            }
          : prev
      );
      notify('Dispatch Accepted • Traffic-Aware Route Active');
    },
    [authToken, incident?.id, notify]
  );

  const markPatientPicked = useCallback(
    async (selectedHospital?: HospitalFacility) => {
      if (!authToken || !incident) return;
      const res = await rescueApi.pickupPatient(
        authToken,
        incident.id,
        selectedHospital
          ? {
              hospitalId: selectedHospital.id,
              hospitalName: selectedHospital.name,
              hospitalLat: selectedHospital.location.lat,
              hospitalLng: selectedHospital.location.lng,
            }
          : undefined
      );
      setIncident((prev) =>
        prev
          ? {
              ...prev,
              status: 'PATIENT_PICKED',
              hospitalId: res.hospital.id,
              hospitalName: res.hospital.name,
              hospitalLocation: { lat: res.hospital.lat, lng: res.hospital.lng },
              etaSeconds: res.route.etaSeconds,
              distanceKm: res.route.distanceKm,
              roadCondition: res.route.roadCondition,
              roadConditionLabel: res.route.roadConditionLabel,
              routeToHospital: res.route.coordinates,
            }
          : prev
      );
      notify(`Patient Picked Up • Routing to ${res.hospital.name}`);
    },
    [authToken, incident, notify]
  );

  const completeTrip = useCallback(async () => {
    if (!authToken || !incident) return;
    await rescueApi.completeIncident(authToken, incident.id);
    setIncident((prev) => (prev ? { ...prev, status: 'COMPLETED', etaSeconds: 0 } : prev));
    notify('Trip Completed • Unit Available');
    refreshLiveState();
  }, [authToken, incident, notify, refreshLiveState]);

  const clearJunction = useCallback(
    async (id: string) => {
      if (!authToken || !incident) return;
      const target = junctions.find((j) => j.id === id);
      const name = target?.name ?? 'Sector Junction';
      await rescueApi.clearJunction(authToken, {
        incidentId: incident.id,
        junctionName: name,
      });
      setJunctions((prev) =>
        prev.map((j) => (j.id === id ? { ...j, status: 'CLEARED', etaSeconds: 0 } : j))
      );
      notify(`Junction Cleared: ${name}`);
    },
    [authToken, incident, junctions, notify]
  );

  const toggleHospitalStandby = useCallback(async () => {
    if (!authToken || !hospital) return;
    const nextOpen = !hospital.standbyAtBay;
    await rescueApi.updateHospitalAvailability(authToken, hospital.id, { isOpen: nextOpen });
    setHospitals((prev) =>
      prev.map((h) => (h.id === hospital.id ? { ...h, standbyAtBay: nextOpen } : h))
    );
    notify(nextOpen ? 'Hospital Bay Open for Incoming Trauma' : 'Hospital Bay Paused');
  }, [authToken, hospital, notify]);

  const updateHospitalBeds = useCallback(
    async (delta: number) => {
      if (!authToken || !hospital) return;
      const current = hospital.availableBeds ?? 0;
      const nextBeds = Math.max(0, current + delta);
      await rescueApi.updateHospitalAvailability(authToken, hospital.id, {
        availableBeds: nextBeds,
      });
      setHospitals((prev) =>
        prev.map((h) =>
          h.id === hospital.id
            ? {
                ...h,
                availableBeds: nextBeds,
                icuBed: `${nextBeds} Beds Available`,
                bedStatus: nextBeds > 0 ? 'AVAILABLE' : 'OCCUPIED',
              }
            : h
        )
      );
      notify(`Updated available beds to ${nextBeds}`);
    },
    [authToken, hospital, notify]
  );

  const toggleDriverOnline = useCallback(async () => {
    if (!authToken || !user) return;
    const nextOnline = !user.isOnline;
    await rescueApi.updateOnlineStatus(authToken, { isOnline: nextOnline });
    setUser((prev) => (prev ? { ...prev, isOnline: nextOnline } : prev));
    notify(nextOnline ? 'Unit Online' : 'Unit Offline');
  }, [authToken, notify, user]);

  const acknowledgeYield = useCallback(() => {
    setCommuterYieldAlert(null);
    notify('Lane clearance acknowledged');
  }, [notify]);

  return (
    <EmergencyContext.Provider
      value={{
        user,
        activeRole,
        setActiveRole,
        citizenTab,
        setCitizenTab,
        userLocation,
        isGpsLocked,
        gpsAccuracyMeters,
        incident,
        selectedTag,
        setSelectedTag,
        ambulances,
        activeAmbulance,
        junctions,
        hospital,
        hospitals,
        trafficAlerts,
        commuterYieldAlert,
        commuterDistanceMeters: commuterYieldAlert?.distanceMeters ?? 0,
        socketConnected,
        authToken,
        showOnboarding,
        setShowOnboarding,
        toastMessage,
        dismissToast,
        notify,
        loginUser,
        registerCitizenUser,
        registerDriverUser,
        registerAuthorityUser,
        logout,
        refreshLiveState,
        reportAccident,
        acceptDispatch,
        markPatientPicked,
        completeTrip,
        clearJunction,
        toggleHospitalStandby,
        updateHospitalBeds,
        toggleDriverOnline,
        acknowledgeYield,
      }}
    >
      {children}
    </EmergencyContext.Provider>
  );
};

export function useEmergency(): EmergencyContextValue {
  const ctx = useContext(EmergencyContext);
  if (!ctx) {
    throw new Error('useEmergency must be used within an EmergencyProvider');
  }
  return ctx;
}
