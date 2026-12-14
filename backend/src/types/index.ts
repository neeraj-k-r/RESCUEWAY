export type UserRole = 'CITIZEN' | 'DRIVER' | 'POLICE' | 'HOSPITAL';

export type AmbulanceType = 'ALS' | 'BLS';
export type AmbulanceStatus = 'AVAILABLE' | 'DISPATCHED' | 'BUSY';

export type IncidentSeverity = 'MINOR' | 'SEVERE' | 'CRITICAL';
export type IncidentStatus =
  | 'REPORTED'
  | 'ACCEPTED'
  | 'PATIENT_PICKED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface JwtPayload {
  userId: string;
  role: UserRole;
  phone: string;
}
