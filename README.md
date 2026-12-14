# RescueWay — Emergency Dispatch & Crowd-Sourced Traffic Clearance Platform

RescueWay is a real-time emergency ambulance dispatch, traffic-aware routing, and crowd-sourced **"Clear the Path"** traffic-clearance ecosystem built with **React + TypeScript + Tailwind CSS** (`frontend/`) and **Node.js + Express + Socket.io + PostgreSQL/PostGIS** (`backend/`).

## Architecture

- **`frontend/`**: React, Vite, TypeScript, Tailwind CSS, Lucide Icons, `@react-google-maps/api`, and `socket.io-client`.
  - 5 operational role views: **Citizen**, **Ambulance Driver**, **Commuter Yield Radar**, **Traffic Police Green Corridor**, and **Hospital Emergency Ward**.
- **`backend/`**: Node.js, Express, TypeScript, Zod, JWT, `pg` (PostgreSQL + PostGIS), Socket.io, `@turf/turf`, and Google Maps Routes API (`computeRoutes` with `TRAFFIC_AWARE`).
  - Spatial deduplication (`100m / 3min` via `ST_DWithin`), atomic `SELECT ... FOR UPDATE` dispatch acceptance, 10km→25km fallback matcher, 500m Police Green Corridor alerts, and 1.2km forward geofence commuter yield alerts.

## Required Environment Variables & API Keys

### Backend (`backend/.env`)
- `PORT=5000`
- `DATABASE_URL` — PostgreSQL (or Supabase) connection string with **PostGIS** enabled.
- `JWT_SECRET` — Secret key for signing JWTs.
- `GOOGLE_MAPS_API_KEY` — Google Cloud API key with **Routes API** enabled.

### Frontend (`frontend/.env`)
- `VITE_API_URL=http://localhost:5000`
- `VITE_GOOGLE_MAPS_API_KEY` — Google Cloud API key with **Maps JavaScript API** enabled.

## Quick Start

1. **Apply Database Schema** (`backend/src/db/schema.sql`) to your PostGIS-enabled PostgreSQL database.
2. **Start Backend**:
   ```bash
   cd backend
   npm install
   npm run dev
   ```
3. **Start Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
