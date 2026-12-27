# Petal & Plate

A personal, empty-start recipe garden designed for GitHub Pages.

## Publish with GitHub Pages
1. Open the repository Settings → Pages.
2. Under Build and deployment, choose Deploy from a branch.
3. Select branch main and folder /(root), then Save.
4. Wait for the Pages deployment. Expected address: https://macyfumer855-creator.github.io/petal-and-plate/.

## Features in this static version
- Add, edit, delete and favourite recipes.
- Recipe details, source/creator attribution, tags, personal ratings and image upload.
- Collections, weekly meal planner, shopping list, pantry list and cooking journal.
- Guided step-by-step cooking mode, print styles, dark mode and search/filtering.
- JSON backup export and restore.
- Basic app-shell offline caching after the first successful visit.

## Data and privacy — important
This is a static GitHub Pages site. Recipe data is stored in local storage in the browser profile on the device where you use it. It does not synchronize between devices. Clearing site/browser data can remove the collection. Export a JSON backup regularly and keep it somewhere safe. Image uploads are stored as browser data with the recipe and consume browser storage quota.

There is no genuine owner authentication or server-side access control in this version. A public GitHub Pages site and its frontend cannot securely hide a private admin area or private recipe data. Do not store sensitive information here. Real private owner access and multi-device cloud sync require a backend such as Supabase or Firebase with authentication and properly configured database/storage rules; never put service-role secrets in frontend code.

## Current limitations
- Recipe import is via JSON backup restore; no social-media scraping/import integration is claimed.
- Ingredient quantities are kept as entered. Automatic unit conversion and serving scaling are not implemented, to avoid guessing ambiguous ingredient quantities.
- Planner is a weekly planner; a separate monthly calendar is not implemented.
- Cooking mode has step navigation; multiple independent timers, voice controls and screen-wake controls are not implemented.
- Pantry expiry notices are shown in-app when the pantry view is opened; no push notifications are sent.
- Journal supports text entries and a simple cooking count; journal photo uploads and advanced summaries are not implemented.
- Recipe version history is limited to a small in-record history when a recipe is edited; it is not a full restore interface.

## Local development
Open index.html through a local static server for best PWA behavior. GitHub Pages also serves the required HTTPS origin. No build step or paid dependency is required.
