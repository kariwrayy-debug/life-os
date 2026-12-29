# Life OS (PWA + Firebase Firestore)

Personal, banner-free mobile web app hosted for free on **GitHub Pages**, backed by **Google Cloud / Firebase Firestore** with **Google Sign-In**.

## Structure

- `index.html` — Mobile app shell, bottom navigation, Auth screen, shared modals
- `manifest.json` & `sw.js` — Installable full-screen Progressive Web App (PWA)
- `css/app.css` — Safe-area layout, animations, polish
- `js/firebase-config.js` — Public Firebase web config (security is enforced by Auth + Firestore rules)
- `js/firebase.js` — Firebase Auth + Firestore offline-enabled client
- `js/db.js` — All database reads/writes in one clean module
- `js/schedule.js` — Timezone-safe date & recurring schedule helpers
- `js/ui.js` — Escaping, toasts, confirm modal, scroll preservation
- `js/views/` — Modular screens (`home.js`, `clean.js`, `life.js`, `meals.js`)
- `firestore.rules` — Security rules to paste into Firebase Console → Firestore Database → Rules

## Privacy & Security

No personal data or private API keys live in this repository. Only verified emails listed in your Firebase `firestore.rules` can read or write data.

