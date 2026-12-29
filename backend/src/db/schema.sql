-- RescueWay Phase 1 Database Migration (PostgreSQL + PostGIS)
-- Enables PostGIS spatial types (GEOGRAPHY(Point, 4326), GEOGRAPHY(LineString, 4326))

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Users (Citizens, Drivers, Traffic Police, Hospital Admins)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(24) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(16) NOT NULL CHECK (role IN ('CITIZEN', 'DRIVER', 'POLICE', 'HOSPITAL')),
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  commuter_mode BOOLEAN NOT NULL DEFAULT FALSE,
  current_location GEOGRAPHY(Point, 4326),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_current_location_gist ON users USING GIST (current_location);

-- 2. Hospitals
CREATE TABLE IF NOT EXISTS hospitals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name VARCHAR(180) NOT NULL,
  location GEOGRAPHY(Point, 4326) NOT NULL,
  specialties TEXT[] NOT NULL DEFAULT '{}',
  available_beds INT NOT NULL DEFAULT 0 CHECK (available_beds >= 0),
  is_open BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_hospitals_location_gist ON hospitals USING GIST (location);

-- 3. Ambulances
CREATE TABLE IF NOT EXISTS ambulances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plate_number VARCHAR(32) NOT NULL UNIQUE,
  ambulance_type VARCHAR(8) NOT NULL CHECK (ambulance_type IN ('ALS', 'BLS')),
  license_number VARCHAR(64) NOT NULL,
  hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'DISPATCHED', 'BUSY')),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  current_location GEOGRAPHY(Point, 4326)
);

CREATE INDEX IF NOT EXISTS idx_ambulances_status ON ambulances (status);
CREATE INDEX IF NOT EXISTS idx_ambulances_current_location_gist ON ambulances USING GIST (current_location);

-- 4. Incidents
CREATE TABLE IF NOT EXISTS incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_code VARCHAR(32) NOT NULL UNIQUE,
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  ambulance_id UUID REFERENCES ambulances(id) ON DELETE SET NULL,
  hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('MINOR', 'SEVERE', 'CRITICAL')),
  incident_type VARCHAR(64) NOT NULL,
  accident_location GEOGRAPHY(Point, 4326) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'REPORTED' CHECK (
    status IN ('REPORTED', 'ACCEPTED', 'PATIENT_PICKED', 'COMPLETED', 'CANCELLED')
  ),
  route_polyline TEXT,
  route_corridor GEOGRAPHY(LineString, 4326),
  selected_hospital_name VARCHAR(180),
  selected_hospital_location GEOGRAPHY(Point, 4326),
  witness_count INT NOT NULL DEFAULT 1 CHECK (witness_count >= 1),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents (status);
CREATE INDEX IF NOT EXISTS idx_incidents_accident_location_gist ON incidents USING GIST (accident_location);
CREATE INDEX IF NOT EXISTS idx_incidents_route_corridor_gist ON incidents USING GIST (route_corridor);
