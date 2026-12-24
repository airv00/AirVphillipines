# AirVphillipines
These rules are a baseline, not a complete production booking implementation. They intentionally prevent customers from directly updating destination inventory. Consequently, the client-side booking transaction in section 5 needs to be moved to a trusted Firebase Cloud Function before it can work with these rules.

The static site is in the repository root for GitHub Pages. Replace the placeholder values in `firebase.js` with the configuration from the Firebase project, and add the project domain to Firebase Authentication's authorized domains.
