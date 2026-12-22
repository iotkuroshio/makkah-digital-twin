# Makkah Hypermarket – Digital Twin (demo)

An interactive 3D digital twin of **Makkah Hypermarket, Al Amarat branch (Muscat, Oman)**, built by **Kuroshio AI**.
It runs in any modern web browser and shows the building, both floors and all monitored equipment with live (demo) data.

> The numbers on the cards are **simulated demo data** that change every 2 seconds. They are not connected to real meters yet.

## What you can do

- **Outside / Ground floor / First floor** buttons: the roof and upper floor are cut away so you can see inside.
- **Click any coloured dot or any monitored item**: the camera turns and zooms to it and a card shows its live data.
- **35 monitored items**: chiller, refrigeration condenser, 10 rooftop units, 4 split ACs, 3 water tanks, chiller room, freezer room, 4 display chillers, 4 island freezers, utility meter (incomer), MDB, SMDB ground floor, SMDB first floor and 2 escalators.
- **Animations**: spinning fans (chiller, condenser, rooftop units, split ACs, cold-room evaporators), moving escalator steps, opening doors, cold air in the cold rooms.
- **Electrical room**: clicking the MDB opens the door and shows the panel and 5 smart energy meters with live displays.
- **Chiller / freezer rooms**: clicking opens the door (only one at a time) and shows racks with stock and cold air.

## Folder structure

```
public/                 everything the browser loads
  index.html            main page
  login.html, login.css sign-in page
  app.js                3D scene, views, clicking, cards
  equipment.js          list of monitored equipment + demo data
  extras.js             fans, escalators, doors, meters, freezer stock, cold rooms
  app.css               page styling
  vendor/               three.js r170 (3D library) files
  brand/                Kuroshio AI and Makkah logos
  assets/               3D model in 4 MB pieces (ext / gf / ff) + sky image
api/login.js            checks username/password and sets a sign-in cookie
api/logout.js           signs out
middleware.js           sends anyone who is not signed in to the login page
vercel.json             page headers (so pages open instead of downloading)
```

The 3D model is split into 4 MB pieces (`*.glb.p0`, `*.glb.p1` …). `assets/parts.json` lists them and the page joins them again when it loads.

## Run it on your computer (no login)

You only need Python.

```bash
cd public
python -m http.server 8000
```

Then open **http://localhost:8000** in Chrome or Edge. The login does not run locally; the page opens directly.

## Put it online with Vercel (with login)

1. Import this repository in Vercel (**Add New → Project**). Framework: **Other**. Output directory: **public**. No build command.
2. Add these **Environment Variables** in the Vercel project settings:

   | Name | What it is |
   |---|---|
   | `DEMO_USER` | login username |
   | `DEMO_PASS` | login password |
   | `AUTH_SECRET` | a long random text used to sign the login cookie (e.g. 64 random letters/numbers) |

3. Deploy. Visitors will see the login page first; a successful login lasts 7 days.

Never put the real password or secret in this repository — keep them only in Vercel's environment variables.

## Tech used

- [three.js](https://threejs.org) r170 for the 3D view (files included in `public/vendor/`)
- 3D model made in Blender, exported as glTF, compressed with gltf-transform (meshopt)
- Vercel Routing Middleware + Serverless Functions for the login

---
© Kuroshio AI · www.kuroshioai.com
