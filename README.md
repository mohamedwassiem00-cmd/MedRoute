# MedRoute – Full-Stack Emergency Ambulance Coordination Portal

A polished academic demonstration based on the supplied MedRoute project report.

## Features
- Caller request submission with required-field and 10-digit Indian mobile validation
- Dispatcher assignment of available ambulances
- Driver trip progression: Assigned → En Route → Picked Up → Completed
- Hospital incoming-case view\n- Dispatcher response messages saved with each request and visible in request tracking
- Admin ambulance availability management
- Dashboard counters and SQLite persistence
- Responsive layout for desktop and mobile

## Requirements
- Node.js 18 or newer
- Internet connection for Bootstrap and Google Fonts CDN

## Run locally in VS Code
1. Extract this ZIP.
2. Open the `MedRoute_FullStack` folder in VS Code.
3. Open Terminal in that folder.
4. Run:
   ```bash
   npm install
   npm start
   ```
5. Open `http://localhost:3000`.

The SQLite database `medroute.db` is created automatically in the project folder.

## Demo walkthrough
1. Select **Caller**, submit a sample emergency request.
2. Select **Dispatcher**, open Dispatch Center and assign an available ambulance.
3. Select **Driver**, advance the trip through En Route, Picked Up and Completed.
4. Select **Hospital**, view the incoming case.
5. Select **Admin**, open Ambulance Fleet to manage availability.

## Publish
This is a Node.js application, so publish it to a Node-compatible host (for example Render) rather than a static-only site. Set the build command to `npm install` and start command to `npm start`. Configure a persistent disk and set `DB_FILE` to a path on that disk if you want SQLite records to survive redeployments. Then use the HTTPS URL supplied by the host.

## Important limitations
- The role selector is a demonstration switch, not secure production authentication. Do not use real patient data.
- No real GPS, SMS, hospital integration, or live dispatch network is included.
- This academic prototype does not replace official emergency services. In India, call 108 for an actual emergency.
- Before real-world use, implement verified user accounts, server-side authorization, privacy controls, audit logs, backups, monitoring and security review.
