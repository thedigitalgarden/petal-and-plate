# Petal & Plate

A free recipe collection hosted on GitHub Pages, with shared recipes stored in Google Sheets through a Google Apps Script web app.

## Live site

https://macyfumer855-creator.github.io/petal-and-plate/

## How it works

- Visitors can browse the shared recipe collection without signing in.
- Only an administrator with a valid server-checked password can add, edit, or delete shared recipes.
- Shared recipe records are read from and written to the connected Google Sheets database through the Apps Script deployment.
- The administrator password and signing secret belong in Apps Script Script Properties. They must never be placed in this repository or frontend JavaScript.
- Saved recipes, collections, meal plans, shopping lists, pantry entries, journal entries, and theme preference are stored locally in each visitor's browser. They do not automatically synchronize between visitors or devices.
- Export a JSON backup regularly. Clearing browser data can remove locally stored personal information.
- Recipe photos are resized and compressed in the browser before being sent to the shared database.

## Publish with GitHub Pages

1. Open repository Settings → Pages.
2. Under Build and deployment, choose Deploy from a branch.
3. Select branch `main` and folder `/(root)`, then save.
4. Wait for GitHub Pages to publish the latest commit.

## Important limitations

- Google Sheets and Apps Script are free Google services, but are subject to Google's quotas and service availability.
- The Apps Script deployment must remain active and allow public access for visitors to read shared recipes.
- Administrator access is checked by the Apps Script backend; the frontend only stores a short-lived session token. Do not treat a static website as a place to store highly sensitive information.
- Personal tools such as Saved, Collections, Meal Planner, Shopping List, Pantry, and Journal are browser-local. They are not shared between visitors.
- There is no automatic import from social platforms. Add the recipe details and include the original creator/source link when available.
- Ingredient quantities remain as entered. Automatic serving scaling and unit conversion are not provided.
- Backup restore replaces the personal data currently stored in that browser. Export first if you want to keep a copy.

## Local development

Open `index.html` through a local static server for best PWA behavior. GitHub Pages serves the site over HTTPS. No build step or paid hosting dependency is required.
