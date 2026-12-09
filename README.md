# CampusConnect — Campus Mentorship & Peer Tutoring Platform

CampusConnect is a full-stack university mentorship and peer-tutoring platform that connects junior students (mentees) with senior peers (mentors) for structured 1-on-1 academic tutoring, conflict-free slot booking, live WebRTC video classrooms, and verified session reviews.

---

## Table of Contents
1. [Project Overview & Key Features](#project-overview--key-features)
2. [Tech Stack](#tech-stack)
3. [System & Folder Architecture](#system--folder-architecture)
4. [PostgreSQL (Supabase) Database Schema & ER Chart](#postgresql-supabase-database-schema--er-chart)
5. [Feature Walkthroughs & Screenshots](#feature-walkthroughs--screenshots)
6. [WebRTC Video & Real-Time Signaling](#webrtc-video--real-time-signaling)
7. [API & Security Architecture](#api--security-architecture)
8. [Installation, Setup & Scripts](#installation-setup--scripts)
9. [Environment Variables](#environment-variables)
10. [Demo Accounts](#demo-accounts)

---

## Project Overview & Key Features

* **Role-Based Portals**: Dedicated dashboards and protected routes for **Students**, **Mentors**, and **Admins**.
* **Mentor Discovery**: Search by name/bio and filter by department, subject, minimum rating, and sort order.
* **Conflict-Free Booking Engine**: Mentors publish fixed availability slots; students book slots with server-side overlap/conflict checks and instant email confirmation (`nodemailer` + Ethereal test fallback).
* **Live 1-on-1 WebRTC Video Classroom**: Peer-to-peer audio/video, screen sharing, and live in-call chat powered by PeerJS, Socket.io signaling, and runtime STUN/TURN configuration (`/api/webrtc`).
* **Closed-Loop Reviews**: 1–5 star ratings and written reviews restricted to completed sessions, automatically recalculating mentor ratings.
* **Admin Console**: Live-synced platform analytics, user management (`active` / `disabled` status, edit, delete), and booking lifecycle controls.
* **Resilient Database Layer**: Supabase PostgreSQL backend with custom DNS fallback (`8.8.8.8` / `1.1.1.1`) for campus/ISP DNS issues and an in-memory `dbStore` fallback if Supabase is unreachable.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18 (Vite 4), Tailwind CSS 3, React Router v6, Context API, Axios, Lucide Icons, PeerJS Client, Socket.io Client |
| **Backend** | Node.js (`>=22`), Express.js, Socket.io, PeerJS Server, `jsonwebtoken`, `bcryptjs`, `nodemailer`, `compression` |
| **Database** | **Supabase (PostgreSQL)** via `@supabase/supabase-js`, SQL migrations (`supabase/migrations/`) |
| **Deployment** | Unified single-service full-stack deployment on **Render** (`render.yaml`, Express serving `frontend/dist`) |

---

## System & Folder Architecture

```text
mentor_campus1/
├── frontend/                     # React + Vite SPA
│   └── src/
│       ├── components/           # Modular UI (admin, booking, common, dashboard, mentors, reviews, video)
│       ├── context/              # AppContext (auth, bookings, mentors, notifications, Socket.io sync)
│       ├── pages/                # Route views (Home, Mentors, Login, Dashboards, Bookings, VideoCall, etc.)
│       ├── routes/               # AppRoutes with role-based route guards
│       ├── services/             # Axios apiClient + domain API services + Socket.io client
│       └── utils/                # webrtcConfig, storage, formatters, validators
│
├── backend/                      # Express REST API + Socket.io + PeerJS signaling server
│   └── src/
│       ├── config/               # env.js & supabase.js (with resilient DNS fallback)
│       ├── controllers/          # Request/response handlers (auth, mentor, booking, availability, review, admin, notification)
│       ├── middleware/           # authMiddleware (JWT), roleMiddleware (RBAC), validationMiddleware, errorMiddleware
│       ├── routes/               # /api/* REST endpoints + /api/webrtc ICE/TURN config
│       ├── services/             # Business logic & Supabase queries + dbStore fallback
│       ├── scripts/              # seedSupabase.js, testInstantEmail.js, testVideoCallFlow.js
│       ├── utils/                # jwt, password (bcryptjs), sendEmail, socketEmitter, validators
│       ├── app.js                # Express app, compression, CORS, API routes, static SPA serving
│       └── server.js             # HTTP server + Socket.io + PeerJS startup
│
├── supabase/
│   └── migrations/               # PostgreSQL schema, indexes, auth NULL-token fix, and RLS migrations
├── docs/screenshots/             # Verified UI screenshots
├── render.yaml                   # Render single-service deployment config
└── package.json                  # Root monorepo scripts (install-all, build, start, dev)
```

---

## PostgreSQL (Supabase) Database Schema & ER Chart

The database is defined in [supabase/migrations/20261026000000_campusconnect_schema.sql](supabase/migrations/20261026000000_campusconnect_schema.sql) and consists of **6 normalized relational tables** with foreign-key cascading deletes (`ON DELETE CASCADE`), `CHECK` constraints, PostgreSQL `text[]` array columns, and **11 performance indexes**.

```mermaid
erDiagram
    USERS ||--o| MENTORS : "has profile (user_id)"
    USERS ||--o{ BOOKINGS : "books as student (student_id)"
    USERS ||--o{ REVIEWS : "writes (student_id)"
    USERS ||--o{ NOTIFICATIONS : "receives (user_id)"
    MENTORS ||--o{ AVAILABILITY : "publishes (mentor_id)"
    MENTORS ||--o{ BOOKINGS : "conducts (mentor_id)"
    MENTORS ||--o{ REVIEWS : "receives (mentor_id)"
    BOOKINGS ||--o| REVIEWS : "reviewed in (booking_id)"

    USERS {
        text id PK
        text name
        text email UK
        text roll_number UK
        text password_hash
        text role "student | mentor | admin"
        text department
        integer year
        text status "active | disabled"
        timestamptz created_at
    }

    MENTORS {
        text id PK
        text user_id FK
        text bio
        text[] subjects
        text[] expertise
        numeric rating
        integer total_sessions
    }

    AVAILABILITY {
        text id PK
        text mentor_id FK
        text date
        text start_time
        text end_time
        text status "available | booked"
        text subject
    }

    BOOKINGS {
        text id PK
        text student_id FK
        text mentor_id FK
        text subject
        text date
        text start_time
        text end_time
        text status "upcoming | completed | cancelled"
        text meeting_status "disconnected | connecting | connected"
        boolean is_reviewed
    }

    REVIEWS {
        text id PK
        text booking_id FK
        text student_id FK
        text mentor_id FK
        integer rating "1..5"
        text comment
    }

    NOTIFICATIONS {
        text id PK
        text user_id FK
        text title
        text message
        text type
        boolean read
    }
```

### Database Highlights & Migrations
* **Performance Indexes (11 total)**: Foreign-key indexes on `mentors(user_id)`, `availability(mentor_id)`, `bookings(student_id)`, `bookings(mentor_id)`, `reviews(booking_id, student_id, mentor_id)`, `notifications(user_id)`, plus composite query indexes `availability_mentor_date_idx (mentor_id, date)`, `bookings_student_date_idx (student_id, date, start_time)`, and `bookings_status_idx (status)`.
* **Resilient Supabase Client ([backend/src/config/supabase.js](backend/src/config/supabase.js))**: Uses a custom `resilientLookup` + `supabaseFetch` wrapper that tries OS DNS first and automatically falls back to public DNS (`8.8.8.8`, `1.1.1.1`) with a 5-minute IPv4 cache if campus/ISP DNS returns `ENOTFOUND` for `*.supabase.co`.
* **Migrations**:
  * `20261026000000_campusconnect_schema.sql`: Core 6-table schema, `CHECK` constraints, and indexes.
  * `20261026000001_fix_auth_null_tokens.sql`: Normalizes `NULL` token columns in `auth.users` to prevent GoTrue scan errors during user deletion, guarded against `SQLSTATE 42501` in preview environments.
  * `20261208000000_add_bookings_delete_policy.sql` & `20261208000001_disable_rls.sql`: Disables table-level RLS because all database queries run server-side through Express, where authentication and RBAC are enforced via JWT (`authMiddleware.js`) and role guards (`roleMiddleware.js`).

---

## Feature Walkthroughs & Screenshots

### 1. Landing Page (`/`)
**What's happening:** The public entry view renders the hero section, platform statistics, 3-step mentorship workflow, featured academic mentors, and subject domain cards. Clicking **Find Mentors** navigates to `/mentors`, while **Sign In / Register** routes to `/login` or `/register`.

![Landing Page](docs/screenshots/01-landing-page.png)

---

### 2. Authentication & One-Click Demo Login (`/login`)
**What's happening:** Users sign in with email and password or click one of the **Quick Fill** demo buttons (Student, Mentor, Admin).
**How it works:** `POST /api/auth/login` validates credentials in `authService.js` using `bcryptjs.comparePassword` against `users.password_hash` in PostgreSQL, checks that `users.status !== 'disabled'`, and returns a signed JWT (`jsonwebtoken`). The frontend stores the token and attaches it automatically via Axios interceptors on all subsequent API requests.

![Login Page](docs/screenshots/03-login-page.png)

---

### 3. Mentor Discovery & Filtering (`/mentors`)
**What's happening:** Students browse mentor cards showing department, rating, subjects, and available slots, and filter in real time using the **Filter Mentors** sidebar (Search, Department, Subject/Topic, Minimum Rating, Sort By).
**How it works:** `GET /api/mentors` queries `mentors` joined with `users` (excluding disabled accounts) and returns structured mentor profiles with `subjects` and `expertise` arrays.

![Mentors Directory](docs/screenshots/02-mentors-directory.png)

---

### 4. Student Dashboard (`/student/dashboard`)
**What's happening:** Displays personalized KPI cards (Upcoming Sessions, Completed Sessions, Mentors Connected, Pending Reviews), upcoming bookings, recommended mentors, and the academic activity log.
**How it works:** Protected by `AppRoutes` for the `student` role. `AppContext` fetches user-scoped bookings via `GET /api/bookings` (filtered by `student_id`) and subscribes to Socket.io events (`booking_updated`, `availability_updated`) for live UI updates without page reloads.

![Student Dashboard](docs/screenshots/04-student-dashboard.png)

---

### 5. Student Bookings & Session Management (`/student/bookings`)
**What's happening:** Lists the student's **Upcoming Sessions** and **Session History** with quick actions to join live video classrooms, cancel upcoming bookings, or leave a 1–5 star review on completed sessions.
**How it works:** When a student books a slot (`POST /api/bookings`), `bookingService.js` verifies the slot is `available`, checks for overlapping student bookings on the same date/time, inserts the booking row, marks the `availability` slot as `booked`, creates a notification, emits Socket.io updates, and triggers an instant confirmation email via `sendEmail.js`.

![Student Bookings](docs/screenshots/05-student-bookings.png)

---

### 6. Admin Console — Live Analytics (`/admin/dashboard`)
**What's happening:** The **Administration Center** displays real-time platform metrics (Total Students, Total Mentors, Total Sessions, Completed Sessions, Live Video Rooms, Average Rating), a live activity stream, student/mentor ratio, top booked subjects, and session history.
**How it works:** Protected by `roleMiddleware(['admin'])`. `adminController.js` aggregates counts and distributions directly from PostgreSQL (`users`, `mentors`, `bookings`, `reviews`) and broadcasts live platform updates via `socketEmitter.js`.

![Admin Dashboard](docs/screenshots/06-admin-dashboard.png)

---

### 7. Admin Console — User Access Management (`/admin/users`)
**What's happening:** Admins search and filter users (`All`, `Students`, `Mentors`, `Disabled`) and perform **Edit**, **Disable/Enable**, or **Delete** operations directly from the table.
**How it works:** Toggling a user's status updates `users.status` (`active` ⇄ `disabled`) in Supabase. Disabled users are immediately blocked from logging in by `authService.js`.

![Admin Users Table](docs/screenshots/07-admin-users.png)

---

### 8. Admin Console — Booking Lifecycle Control (`/admin/bookings`)
**What's happening:** Admins track all scheduled sessions across the platform, filter by status (`All`, `Upcoming`, `Completed`, `Cancelled`), and mark sessions as **Complete**, **Cancel**, or **Delete**.
**How it works:** Updating a booking's status updates `bookings.status` in PostgreSQL and, on cancellation, frees the corresponding slot back to `available` while pushing real-time Socket.io updates to connected Student and Mentor dashboards.

![Admin Bookings Table](docs/screenshots/08-admin-bookings.png)

---

## WebRTC Video & Real-Time Signaling

CampusConnect includes an integrated 1-on-1 video classroom (`/video-call/:bookingId`):
1. **Signaling (`backend/src/server.js`)**: Socket.io coordinates room joins, peer presence tracking, and real-time in-call text chat.
2. **ICE / TURN Configuration (`backend/src/routes/webrtcRoutes.js`)**: `GET /api/webrtc/ice-servers` dynamically serves Google STUN servers plus optional static or Metered TURN credentials (`METERED_APP_DOMAIN`, `METERED_API_KEY`) for NAT traversal.
3. **PeerJS Media & Screen Share (`frontend/src/pages/VideoCall.jsx`)**: Establishes direct P2P audio/video streams with mic/camera toggles, `getDisplayMedia` screen sharing, glare tie-breaking, and a fallback canvas stream when no physical webcam is attached.

---

## API & Security Architecture

* **REST API Endpoints (`/api/*`)**:
  * `/api/auth` — Register, login, current user profile
  * `/api/mentors` — Mentor directory, search/filter, mentor profile details
  * `/api/availability` — Mentor slot creation, listing, deletion
  * `/api/bookings` — Conflict-checked booking creation, status updates, cancellation
  * `/api/reviews` — Post-session 1–5 star reviews & automatic mentor rating recalculation
  * `/api/admin` — Platform stats, user CRUD/status management, booking management
  * `/api/notifications` — User notifications & read-state updates
  * `/api/webrtc` — Runtime STUN/TURN ICE server configuration
  * `/api/health` — Health check endpoint
* **Authentication & Authorization**:
  * Passwords hashed with `bcryptjs`.
  * Stateless JWTs signed with `JWT_SECRET` and verified in [authMiddleware.js](backend/src/middleware/authMiddleware.js).
  * Role-based access control enforced per route via [roleMiddleware.js](backend/src/middleware/roleMiddleware.js) (`student`, `mentor`, `admin`).

---

## Installation, Setup & Scripts

### Prerequisites
* **Node.js** `>= 22.0.0`
* **npm** `>= 8.0.0`

### Local Development
1. Install dependencies for both frontend and backend:
   ```bash
   npm run install-all
   ```
2. Configure environment files:
   ```bash
   cp frontend/.env.example frontend/.env
   cp backend/.env.example backend/.env
   ```
3. Run frontend and backend concurrently:
   ```bash
   npm run dev
   ```
   * Frontend (Vite): `http://localhost:5173`
   * Backend (Express + Socket.io): `http://localhost:5001` (or `PORT` in `backend/.env`)

### Production / Unified Single-Server Build
```bash
npm run build
npm start
```
When `frontend/dist/index.html` exists, Express serves both the REST/Socket.io backend and the built React SPA from a single origin.

### Utility & Verification Scripts (`backend/src/scripts/`)
* `node backend/src/scripts/seedSupabase.js` — Seed demo users, mentors, availability, and bookings into Supabase.
* `node backend/src/scripts/testInstantEmail.js` — Verify Nodemailer / Ethereal email delivery.
* `node backend/src/scripts/testVideoCallFlow.js` — Verify Socket.io video room signaling flow.

---

## Environment Variables

### Backend (`backend/.env`)
```env
PORT=5001
JWT_SECRET=your_jwt_secret
CORS_ORIGIN=http://localhost:5173
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
EMAIL_USER=
EMAIL_PASS=
```

### Frontend (`frontend/.env`)
```env
VITE_API_BASE_URL=http://localhost:5001/api
VITE_USE_MOCK_DATA=false
VITE_STUN_SERVER=stun:stun.l.google.com:19302
```

---

## Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| **Student** | `student@campusconnect.com` | `student123` |
| **Mentor** | `mentor@campusconnect.com` | `mentor123` |
| **Admin** | `admin@campusconnect.com` | `admin123` |
