# LibreAer for Vercel

This package opens directly to the LibreAer home page and stores each user's
profile and health records in that browser's local storage.

## Deploy

1. Extract this ZIP into a Git repository.
2. Import the repository into Vercel.
3. Keep the detected framework as Next.js and deploy.

No environment variables are required for the device-local version.

The Cloudflare-only account, database, profile-photo, and background push
endpoints are excluded from this package. Browser-local medication reminders
remain available while the app is open, subject to browser notification
permissions.
