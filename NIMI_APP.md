# HortusFox — Houseplant & Garden Care Journal

HortusFox is a calm, local-first houseplant and garden care manager. Track watering and fertilizing schedules across rooms, log growth notes and photos, monitor plant health and pet toxicity warnings, organize seasonal care tasks, and follow cuttings through propagation until they are ready to pot.

## First Steps

1. **Review My Plants right away** — HortusFox opens immediately offline with a starter collection (Monstera Deliciosa, Calathea Orbifolia, Peace Lily, Fiddle Leaf Fig, Golden Pothos, and Rosemary), including plants due for watering today. No account or sign-in is required to browse, filter, edit, or log care.
2. **Log care in one click** — Click **Water**, **Fertilize**, or **Repot** on any plant card (or click **Water All Due** in the toolbar) to advance next-due dates automatically and record a timestamped entry in that plant's care timeline.
3. **Open a Plant Detail & Growth Log** — Click any plant card to inspect its botanical name, light/humidity/soil preferences, watering interval, pet toxicity warning, health status, growth photo and note log, and full care history.
4. **Plan your week in Care Calendar & Tasks** — Switch to **Care Calendar** to view overdue, due-today, and upcoming watering or fertilizing tasks alongside custom recurring reminders.
5. **Organize Locations & Propagations** — Switch to **Locations & Propagation** to configure room microclimates (Living Room, Balcony, Study, Bedroom Sill), advance cuttings from rooting to ready-to-pot, promote rooted cuttings into My Plants in one click, or export/restore a JSON backup.

## Optional AI Botanist & Plant Doctor (Nimi Runtime)

Open **AI Botanist** from the header or from any plant's detail panel whenever you want on-demand AI assistance routed through your connected Nimi PC using the `botanist` text-generation slot:

- **Plant Doctor** — Diagnoses leaf, root, or pest symptoms grounded in the selected plant's species, room light, humidity, soil mix, and recent watering log, and lets you apply the suggested health status and log the diagnosis in one click.
- **Seasonal Care Adjustments** — Reviews your collection for the chosen season (Spring, Summer, Autumn, or Winter) and proposes watering/fertilizing interval adjustments and follow-up care tasks you can apply individually.
- **Plant Description Parser** — Turns a plain-English description of a new plant into a structured Plant Card draft ready to review and add to your collection in one click.

If Nimi is disconnected or the `botanist` slot is not configured yet, clicking an AI action opens Nimi Center to guide setup while leaving all local plants, logs, tasks, and propagations untouched.

## Cross-App Houseplant Integration

When connected to Nimi Runtime, HortusFox passively registers the local partner service `io.github.nimiplatform.hortusfox.plants.v1` (**HortusFox · Houseplant Care**) so permitted Nimi Apps (such as daily planners or household dashboards) can read plants that are overdue or due for watering and fertilizing within a chosen window (`plants.list_due_care`). Access is governed by Nimi Home permissions, and HortusFox unregisters automatically whenever your session disconnects or is revoked.

## Data & Privacy

- All plants, care logs, uploaded growth photos, locations, tasks, and propagation entries are stored locally in your browser's `localStorage` on this device.
- Export or restore a full JSON backup at any time from **Locations & Propagation → Local Backup & Restore**.
- Only the plant care context, symptom notes, or plant description you explicitly submit inside **AI Botanist** is sent to your configured Nimi Runtime model.

## Limitations

- This local-first Nimi App runs entirely in the browser without a PHP server, MariaDB database, multi-user chat, or email/cron notification daemon.
- Local weather APIs and server-side QR code printing from the self-hosted PHP edition are not included.
- Uploaded growth photos are resized and stored in browser `localStorage`; very large photo libraries are subject to browser storage quotas.

## Help & Upstream Project

- HortusFox Nimi adaptation & issue tracker: https://github.com/nimiplatform/hortusfox-web/issues
- Upstream HortusFox project (MIT): https://github.com/danielbrendel/hortusfox-web
- Official HortusFox homepage: https://www.hortusfox.com/
