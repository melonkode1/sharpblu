# Servicely - System Architecture

This document outlines the technical architecture of the Servicely On-Demand Service Marketplace.

## 🌐 Live Architecture View
The detailed HTML version of this architecture can be viewed at:
`https://ais-dev-pznnylhmpbfytlvtfngngj-528396605875.asia-east1.run.app/architecture.html`

---

## 🏗️ Tech Stack
- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS 4.0
- **Backend**: Firebase (Firestore, Auth)
- **UI Components**: shadcn/ui, Lucide Icons
- **Animations**: Motion (Framer)

---

## 📊 Data Model (Firestore)

### 1. `/users`
Stores user profiles and roles.
- `uid`: string (Auth ID)
- `role`: 'customer' | 'provider' | 'admin'
- `location`: { lat, lng, address }
- `active`: boolean (Provider status)

### 2. `/services`
Services offered by providers.
- `providerId`: string
- `name`: string
- `category`: string
- `subCategory`: string
- `price`: number (₹)
- `radius`: number (km)
- `featured`: boolean
- `featuredReason`: string

### 3. `/bookings`
The core transaction entity.
- `customerId`: string
- `providerId`: string | null
- `status`: 'pending' | 'accepted' | 'rejected' | 'arrived' | 'in-progress' | 'completed' | 'payment-pending'
- `totalAmount`: number
- `paymentStatus`: 'unpaid' | 'paid'

---

## 🔄 Core Flows

### Booking Lifecycle
1. **Request**: Customer creates a booking (Broadcast).
2. **Acceptance**: Provider claims the job.
3. **Execution**: Provider updates status (Arrived -> In Progress).
4. **Completion**: Provider requests payment -> Customer pays -> Job Completed.

### Real-time Sync
The application uses Firestore `onSnapshot` listeners to ensure that both Customers and Providers see status updates instantly without page refreshes.

---

## 🛡️ Security
- **RBAC**: Role-Based Access Control enforced via Firestore Security Rules.
- **Validation**: Rules validate data types, required fields, and ownership before any write operation.
- **Privacy**: Customer PII is protected; provider details are hidden during the initial booking phase for privacy.

---

## 📁 Directory Structure
- `/src/pages`: Main application views.
- `/src/components`: Reusable UI and Context Providers.
- `/src/lib`: Shared utilities and error handlers.
- `/src/types`: TypeScript definitions.
- `/src/constants.ts`: Shared business constants (Categories/Subcategories).
