# HomeService (Flutter)

Flutter version of the **HomeService** on-demand service marketplace, ported
from the original React + Vite + Firebase web app. It uses the **same Firebase
project and Firestore database**, so existing users, services and bookings keep
working.

Runs on Android, iOS and web.

## Features

| Area | What it does |
| --- | --- |
| Login | Email/password, sign up as Customer or Provider, Google sign in, phone OTP |
| Customer home | Search with category/sub-category suggestions, categories, popular services (sponsored first, then most booked within 5 km in 24 h), recent bookings |
| Explore | Filter by category and sub-category, search |
| Service details | Price breakup, GPS location, finds the nearest free provider within 3 km, shows distance + ETA, confirms booking |
| Booking details | Live map (OpenStreetMap) with provider and customer positions updated every 5 s, ETA, start OTP, provider actions, status timeline, book again |
| Provider dashboard | Online/offline toggle, earnings and job stats, direct + nearby job requests, active jobs, history with filters, business location |
| My services | Add / edit / delete services from admin templates |
| Admin | Stats, seeding, booking trend and user charts, manage templates, categories and users |
| Everywhere | In-app notifications, dark mode, auto-cancel of requests not accepted in 30 min |

Booking lifecycle: `pending → accepted → arrived → in-progress (OTP) → payment-pending → completed`.
If a provider declines, the customer's app assigns the next nearest provider.

## Project layout

```
lib/
  main.dart, app.dart        app start, routing (go_router), role guards
  firebase_options.dart      Firebase settings + named Firestore database id
  core/                      constants, theme, helpers (distance, ETA, OTP)
  models/                    UserProfile, Booking, ProviderService, ServiceTemplate, ...
  services/                  AuthService, BookingService (matching + lifecycle),
                             LocationService, NotificationService, ThemeController
  screens/                   one file per screen
  widgets/                   app shell, live map, shared UI
firebase/firestore.rules     security rules from the original app
```

## Setup

1. Install Flutter 3.50+ (stable).
2. `flutter pub get`
3. Connect Android/iOS to Firebase project `ridecabapp` (web already works):
   ```
   dart pub global activate flutterfire_cli
   flutterfire configure --project=ridecabapp
   ```
   This adds `google-services.json` and `GoogleService-Info.plist`.
   You do not need to replace `lib/firebase_options.dart`.
4. In the Firebase console, turn on the sign-in methods you need
   (Email/Password, Google, Phone). For Google and phone sign in on Android,
   add your app's SHA-1 and SHA-256 fingerprints.
5. Run: `flutter run`

Firestore may ask for composite indexes the first time some queries run
(for example bookings by `customerId` ordered by `timestamp`). The error in
the debug console contains a link that creates the index.

## Original web app

The original React + Vite app is kept in `homeservice-web/`.

- Run in the browser: open this repo in GitHub Codespaces. The dev container
  installs packages and starts the app on port 3000 by itself.
- Run locally: `cd homeservice-web && npm install && npm run dev`, then open
  http://localhost:3000.

Google and phone sign in only work on domains listed under Firebase console →
Authentication → Settings → Authorized domains. Add the Codespaces domain
(`<name>-3000.app.github.dev`) or your hosting domain there. Email/password
sign in works without it.

## Notes

- The admin account is the email in `lib/core/constants.dart` (`adminEmails`).
- Payment is recorded as paid when the provider marks the job completed after
  "Request Payment". There is no payment gateway yet.
