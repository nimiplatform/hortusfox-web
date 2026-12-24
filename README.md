> **Independent Nimi adaptation** of [danielbrendel/hortusfox-web](https://github.com/danielbrendel/hortusfox-web)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# HortusFox (Nimi App)

Local-first houseplant and garden care calendar, watering schedule, growth journal, and propagation tracker adapted from [danielbrendel/hortusfox-web](https://github.com/danielbrendel/hortusfox-web) for the Nimi platform (`managed-web` + `web`).

## Upstream Attribution

- **Upstream repository:** https://github.com/danielbrendel/hortusfox-web
- **Baseline version / commit:** v6.5 (`1574ca8`)
- **License:** MIT (`LICENSE` / `LICENSE.txt`, Copyright © 2023–2026 Daniel Brendel)

The self-hosted PHP/Asatru + MariaDB runtime has been replaced with a local-first React 18 + TypeScript + Vite 6 + Tailwind CSS v4 frontend persisted in `localStorage`, preserving HortusFox's botanical workflows, health states, per-location organization, care tasks, and calendar alongside on-demand Nimi AI and passive cross-app integration.

## Features

- **My Plants Grid:** Filter by room/location, HortusFox health state, care due status, or pet safety; search by common/scientific name, tags, or notes; trigger 1-click **Water**, **Fertilize**, and **Repot** actions (plus **Water All Due**) that advance next-due dates automatically; crisp inline SVG botanical illustrations with zero external hotlinks.
- **Plant Detail & Growth Journal:** Manage botanical name, light/humidity/soil preferences, watering and fertilizing intervals, pet toxicity warnings, health states, growth photo/note entries, and a full care history timeline.
- **Care Calendar & Tasks:** Automatic Overdue, Due Today, and Upcoming care queues, interactive monthly care calendar, and recurring custom care tasks.
- **Locations & Propagation Tracker:** Configure room microclimates, track cuttings from cutting → callusing → rooting → ready-to-pot → potted, promote rooted cuttings into My Plants in one click, and export/restore JSON backups.
- **On-Demand AI Botanist (`botanist` slot):** Plant Doctor symptom diagnosis grounded in the selected plant's care history, seasonal care adjustment planner, and natural-language plant description parser.
- **Cross-App Integration (`io.github.nimiplatform.hortusfox.plants.v1`):** Passively provides `plants.list_due_care` (`effect: 'read'`) when connected to Nimi Runtime.

## Development & Verification

```bash
pnpm install
pnpm run sync
pnpm run test
pnpm run build
pnpm run build:web
pnpm run check
pnpm run pack
```
