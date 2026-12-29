export type UserRole = 'CITIZEN' | 'DRIVER' | 'COMMUTER' | 'POLICE' | 'HOSPITAL';

export type IncidentStatus =
  | 'IDLE'
  | 'REPORTED'
  | 'ACCEPTED'
  | 'PATIENT_PICKED'
  | 'COMPLETED'
  | 'CANCELLED';

export type IncidentTag =
  | 'Vehicle Crash'
  | 'Pedestrian / Bike'
  | 'Medical Trauma'
  | 'Fire / Hazard';

export type CitizenNavTab = 'report' | 'live_map' | 'alerts' | 'profile';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface UserProfile {
  id: string;
  name: string;
  role: UserRole;
  phone: string;
  otpVerified: boolean;
  emergencyContact?: string;
  commuterMode?: boolean;
  liveLocationEnabled: boolean;
  // Driver-specific fields
  driverId?: string;
  licenseNumber?: string;
  plateNumber?: string;
  ambulanceType?: 'ALS' | 'BLS';
  agency?: string;
  isOnline?: boolean;
  verified: boolean;
}

export interface AmbulanceUnit {
  id: string;
  callsign: string;
  driverName: string;
  driverId: string;
  plateNumber: string;
  type: 'ALS' | 'BLS';
  rating: number;
  phone: string;
  location: LatLng;
  heading?: number;
  status: 'AVAILABLE' | 'DISPATCHED' | 'TRANSPORTING';
}

export interface TrafficJunction {
  id: string;
  name: string;
  intersection: string;
  location: LatLng;
  status: 'HOLD_TRAFFIC' | 'CLEARING' | 'CLEARED';
  etaSeconds: number;
  assignedUnit: string;
}

export interface HospitalFacility {
  id: string;
  name: string;
  location: LatLng;
  address?: string;
  phone?: string | null;
  distanceMeters?: number;
  isPartner?: boolean;
  availableBeds?: number | null;
  icuBed: string;
  bedStatus: 'RESERVED' | 'AVAILABLE' | 'OCCUPIED';
  traumaTeam: string;
  teamStatus: 'ASSEMBLED' | 'ON_CALL';
  standbyAtBay: boolean;
}

export interface TrafficAlert {
  id: string;
  title: string;
  corridor: string;
  distanceMeters: number;
  severity: 'CRITICAL' | 'WARNING' | 'CLEARED';
  timestamp: string;
  active: boolean;
}

export interface Incident {
  id: string;
  code: string;
  tag: IncidentTag;
  address: string;
  location: LatLng;
  status: IncidentStatus;
  etaSeconds: number;
  distanceKm?: number;
  roadCondition?: 'CLEAR' | 'MODERATE' | 'HEAVY';
  roadConditionLabel?: string;
  reportedAt: string;
  patientSummary: string;
  assignedAmbulanceId: string;
  hospitalId: string;
  hospitalName?: string;
  hospitalLocation?: LatLng;
  policeNotified: boolean;
  hospitalNotified: boolean;
  vehiclesAlerted: boolean;
  routeToAccident: LatLng[];
  routeToHospital: LatLng[];
}
