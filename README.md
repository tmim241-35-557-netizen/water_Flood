# JolBondhu

Community reports, route planning, and safety updates for Bangladesh.

## Project structure

- `frontend/` contains the HTML, CSS, and browser JavaScript.
- `backend/server.js` contains the Express API and application server.
- `backend/data/` contains the SQLite database and uploaded photos.
- `render.yaml` configures a hosted Render service with persistent storage.

## Run locally

Requirements: Node.js 20.17 or newer and npm.

```sh
npm ci
npm start
```

Open [http://localhost:3001](http://localhost:3001). Set `PORT` if that port is
already in use. In local development, the seeded administrator is
`admin@drainwatch.com` with PIN `123456`; change it before sharing a local
instance. Set `ADMIN_PASSWORD` to configure the administrator PIN; the value
is applied to the seeded administrator whenever the server starts.

The database and uploaded photos are stored in `backend/data/`. This runtime
data is excluded from Git to avoid publishing report and photo contents. A
new hosted instance starts with its own database and seeded safe roads; local
reports/photos are not copied automatically. Set `DATA_DIR` to change the
data directory. `JWT_SECRET` and `ADMIN_PASSWORD` are required when
`NODE_ENV=production`. Use `npm run dev` for automatic restarts while
developing.

## Deploy to Render

1. Push this project to a Git repository and connect that repository to Render.
2. Create a new service using the included `render.yaml` Blueprint.
3. Enter a strong `ADMIN_PASSWORD` when prompted. Render generates the
   `JWT_SECRET` and mounts persistent storage for the database and photos.
4. Open the public `onrender.com` URL shown on the Render service page.

The public URL is assigned by Render after the Blueprint is deployed; it
cannot be created from a local project alone. This workspace is not connected
to a Git repository or Render account, so deployment and the permanent public
URL are still pending. The persistent disk requires a Render plan that
supports disks.
