const API_BASE_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:5000';

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }

  return data as T;
}

export const rescueApi = {
  registerCitizen: (payload: {
    name: string;
    phone: string;
    password: string;
    commuterMode?: boolean;
    lat?: number;
    lng?: number;
  }) => apiRequest<{ token: string; user: Record<string, unknown> }>('/api/auth/register-citizen', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  registerDriver: (payload: {
    name: string;
    phone: string;
    password: string;
    plateNumber: string;
    ambulanceType: 'ALS' | 'BLS';
    licenseNumber: string;
    lat?: number;
    lng?: number;
  }) =>
    apiRequest<{
      token: string;
      user: Record<string, unknown>;
      ambulance: Record<string, unknown>;
    }>('/api/auth/register-driver', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { phone: string; password: string }) =>
    apiRequest<{
      token: string;
      user: Record<string, unknown>;
      ambulance?: Record<string, unknown>;
      hospital?: Record<string, unknown>;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getActiveIncidents: (token: string) =>
    apiRequest<{
      incidents: Array<{
        id: string;
        incident_code: string;
        reporter_id: string;
        ambulance_id: string | null;
        hospital_id: string | null;
        severity: 'MINOR' | 'SEVERE' | 'CRITICAL';
        incident_type: string;
        status: 'REPORTED' | 'ACCEPTED' | 'PATIENT_PICKED' | 'COMPLETED' | 'CANCELLED';
        route_polyline: string | null;
        route_coordinates: Array<{ lat: number; lng: number }>;
        witness_count: number;
        created_at: string;
        lat: number;
        lng: number;
        driver_name: string | null;
        driver_phone: string | null;
        plate_number: string | null;
        ambulance_type: 'ALS' | 'BLS' | null;
        hospital_name: string | null;
        hospital_lat: number | null;
        hospital_lng: number | null;
        distance_km: number | null;
      }>;
    }>('/api/incidents/active', {}, token),

  reportIncident: (
    token: string,
    payload: {
      lat: number;
      lng: number;
      severity: 'MINOR' | 'SEVERE' | 'CRITICAL';
      incidentType: string;
    }
  ) =>
    apiRequest<{ merged: boolean; incident: Record<string, unknown> }>(
      '/api/incidents/report',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  acceptIncident: (token: string, incidentId: string) =>
    apiRequest<{
      incident: Record<string, unknown>;
      ambulance: Record<string, unknown>;
      route: {
        coordinates: { lat: number; lng: number }[];
        etaSeconds: number;
        distanceKm?: number;
        roadCondition?: 'CLEAR' | 'MODERATE' | 'HEAVY';
        roadConditionLabel?: string;
      };
    }>(`/api/incidents/${incidentId}/accept`, { method: 'POST' }, token),

  pickupPatient: (
    token: string,
    incidentId: string,
    selectedHospital?: {
      hospitalId?: string;
      hospitalName?: string;
      hospitalLat?: number;
      hospitalLng?: number;
    }
  ) =>
    apiRequest<{
      incident: Record<string, unknown>;
      hospital: { id: string; name: string; lat: number; lng: number };
      route: {
        coordinates: { lat: number; lng: number }[];
        etaSeconds: number;
        distanceKm?: number;
        roadCondition?: 'CLEAR' | 'MODERATE' | 'HEAVY';
        roadConditionLabel?: string;
      };
    }>(
      `/api/incidents/${incidentId}/pickup`,
      {
        method: 'POST',
        body: selectedHospital ? JSON.stringify(selectedHospital) : undefined,
      },
      token
    ),

  completeIncident: (token: string, incidentId: string) =>
    apiRequest<{ incident: Record<string, unknown> }>(
      `/api/incidents/${incidentId}/complete`,
      { method: 'POST' },
      token
    ),

  updateHospitalAvailability: (
    token: string,
    hospitalId: string,
    payload: { isOpen?: boolean; availableBeds?: number }
  ) =>
    apiRequest<{ hospital: Record<string, unknown> }>(
      `/api/hospitals/${hospitalId}/availability`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      token
    ),

  clearJunction: (
    token: string,
    payload: { incidentId: string; junctionName: string }
  ) =>
    apiRequest<Record<string, unknown>>(
      '/api/police/clear-junction',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  registerAuthority: (payload: {
    name: string;
    phone: string;
    password: string;
    role: 'POLICE' | 'HOSPITAL';
    hospitalName?: string;
    availableBeds?: number;
    lat?: number;
    lng?: number;
  }) =>
    apiRequest<{
      token: string;
      user: Record<string, unknown>;
      hospital?: Record<string, unknown>;
    }>('/api/auth/register-authority', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateOnlineStatus: (
    token: string,
    payload: { isOnline?: boolean; commuterMode?: boolean; lat?: number; lng?: number }
  ) =>
    apiRequest<{ user: Record<string, unknown> }>(
      '/api/users/online-status',
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      token
    ),

  getNearby: (lat: number, lng: number, radiusKm = 50) =>
    apiRequest<{
      ambulances: Array<{
        id: string;
        driver_id: string;
        driver_name: string;
        plate_number: string;
        ambulance_type: 'ALS' | 'BLS';
        status: 'AVAILABLE' | 'DISPATCHED' | 'BUSY';
        lat: number;
        lng: number;
      }>;
      hospitals: Array<{
        id: string;
        name: string;
        address?: string;
        phone?: string | null;
        distance_meters?: number;
        is_partner?: boolean;
        available_beds: number | null;
        is_open: boolean;
        lat: number;
        lng: number;
      }>;
    }>(`/api/map/nearby?lat=${lat}&lng=${lng}&radiusKm=${radiusKm}`),

  searchHospitals: (q: string, lat: number, lng: number) =>
    apiRequest<{
      hospitals: Array<{
        id: string;
        name: string;
        address?: string;
        phone?: string | null;
        distance_meters?: number;
        is_partner?: boolean;
        available_beds: number | null;
        is_open: boolean;
        lat: number;
        lng: number;
      }>;
    }>(
      `/api/map/hospitals/search?q=${encodeURIComponent(q)}&lat=${lat}&lng=${lng}`
    ),
};
