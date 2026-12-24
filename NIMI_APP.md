# HortusFox — Native REST API Companion

Connect Nimi Desktop directly to your self-hosted HortusFox PHP/MariaDB workspace (MIT; zero starter demo plants, zero localStorage mock gardens).

## What You Can Do

- **Secure API Key Custody**: Connect to your self-hosted HortusFox server URL with an API key encrypted at rest via OS Electron `safeStorage` (atomic `0600` writes, never plaintext). The Electron main-process proxy injects `token=...` exclusively inside `POST` form bodies (`application/x-www-form-urlencoded`) — never in URL query strings and never exposed to the renderer.
- **Live Plant, Location, Care Log, Task & Inventory Management**: Browse real locations (`/api/locations/list`), browse/search/inspect/add plants (`/api/plants/list`, `/api/plants/search`, `/api/plants/get`, `/api/plants/add`, `/api/plants/update`), log real watering/care journal entries (`/api/plants/log/fetch`, `/api/plants/log/add`), manage care tasks (`/api/tasks/fetch`, `/api/tasks/add`, `/api/tasks/edit`), and inspect supplies (`/api/inventory/fetch`, `/api/inventory/amount/inc`, `/api/inventory/amount/dec`).
- **Fail-Closed Destructive & Admin Guard**: Destructive removal routes (`/api/plants/remove`, `/api/plants/log/remove`, `/api/tasks/remove`, `/api/inventory/remove`, `/api/location/remove`, `/api/calendar/remove`) and admin/backup import routes (`/api/backup/import`, `/api/attribute/schema/*`) are blocked fail-closed in the Electron proxy (HTTP 403) unless explicitly unlocked AND confirmed per action.
- **On-Demand AI Plant Care Advisor**: Invoke `botanist` (`text.generate`) through Nimi Runtime to diagnose leaf/pest symptoms and suggest watering routines grounded in your real HortusFox plant profiles and care logs.

## First Steps

1. Generate an API key in your self-hosted HortusFox Admin settings (for example `http://127.0.0.1:8080`).
2. Enter your HortusFox Server URL and API key, click **Test Connection**, and click **Connect & Encrypt Key**.
3. Browse plants by location, search your collection, log watering or care entries, manage tasks, or consult the AI Plant Care Advisor.

## Data Handling & Limitations

- All HortusFox requests are proxied through the Electron main process strictly to your configured server origin with SSRF protection and POST-body token injection.
- Signing out or revoking your Nimi session immediately relocks destructive guards, clears stored credentials, and resets the account-scoped renderer.
- Report issues at [Nimi Issues](https://github.com/nimiplatform/nimi/issues).
