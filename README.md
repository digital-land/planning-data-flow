# Planning Data Flow Map

An interactive visualisation of the [Planning Data](https://www.planning.data.gov.uk) pipeline — showing how a single endpoint URL travels through collection, conversion, and transformation to produce facts and entities.

Built with React Flow, each node in the graph fetches live data from the Planning Data APIs and displays it inline. Enter an endpoint URL and watch the data propagate through the pipeline in real time.

---

## What it shows

```
Endpoint ─┬─► Endpoint Health
          │
          └─► Resources ──► Collect ─┬──► Collect Log ──► Convert Status ──► Transform ──► Facts ──► Fact ──► Entity
                                     │
                                     └──► Issues
```

| Node | What it does |
|---|---|
| **Endpoint** | Input field for an endpoint URL. Looks up the dataset, endpoint hash, and resource hash from Datasette's `performance` database |
| **Endpoint Health** | Shows the latest collection status for that endpoint |
| **Resources** | Lists all resources associated with the endpoint; highlights the active one |
| **Collect** | Process node — represents the collection stage |
| **Collect Log** | Shows the HTTP log entries for the active resource |
| **Convert Status** | Shows whether the resource converted successfully |
| **Transform** | Process node — represents the transformation stage |
| **Facts** | Lists all facts produced from the resource; click a row to select one |
| **Fact** | Shows the full detail of the selected fact |
| **Entity** | Fetches and displays the entity the fact belongs to |
| **Issues** | Lists all issue types found in the resource, grouped by severity |

---

## Entity search

The **Entity search** tab runs the trace in reverse. Enter an entity number (or paste a `planning.data.gov.uk/entity/…` URL) and the graph shows every endpoint URL that has supplied data for that entity:

```
Source endpoint ─► Resources ─► Facts from endpoint ─┐
Source endpoint ─► Resources ─► Facts from endpoint ─┼─► Current facts ─► Entity
Source endpoint ─► Resources ─► Facts from endpoint ─┘
```

Each endpoint gets its own row, mirroring endpoint search.

| Node | What it does |
|---|---|
| **Source endpoint** | Endpoint URL, organisation, licence and active/ended status. An ended endpoint that is still the only source of a current fact gets a warning. Active endpoints have a button to trace forward in endpoint search |
| **Resources** | Every resource collected from that endpoint, newest first, with how many of the entity's facts each asserted. Resources still in use are highlighted |
| **Facts from endpoint** | Every fact that endpoint has asserted for the entity: current facts first (tagged "only source" when no other endpoint supplies them), then superseded ones struck through |
| **Current facts** | The entity's current facts, each with a dot per endpoint that asserts it (filled = active, hollow = ended). Click a fact (here or in a Facts from endpoint node) to highlight only the endpoint rows behind it |
| **Entity** | The entity from the Planning Data Platform API |

Edges show how many current facts each endpoint supplies. Animated green edges are active endpoints. Dashed grey edges are ended endpoints or endpoints whose facts have all been superseded.

Data comes from the entity provenance document at `files.planning.data.gov.uk/entity-provenance/{entity}.json` (facts → statements → resources → endpoints). The provenance file doesn't record whether an endpoint is still active, so that's looked up in Datasette (`digital-land.endpoint.end_date` and `performance.endpoint_dataset_summary`).

Deep links: `?entity=44000001` opens entity search; `?endpoint=<url-encoded endpoint URL>` opens endpoint search.

Useful examples: `19100001` (one ended endpoint, still the only source), `44000001` (four endpoints from two organisations, two ended), `1800003` (one endpoint, 956 resources).

---

## Data sources

Each node is backed by one of three sources:

| Source | Used for | CORS |
|---|---|---|
| [Planning Data Platform](https://www.planning.data.gov.uk) | Fact, entity and task lookups | ✅ called directly |
| [Datasette](https://datasette.planning.data.gov.uk) | Endpoint search nodes, endpoint status (see below) | ✅ called directly |
| [Planning Data Files](https://files.planning.data.gov.uk) | Entity provenance documents | ❌ not yet. Uses the `/files` Vite proxy in dev |

Datasette databases used:

| Database | Tables | Nodes |
|---|---|---|
| `performance` | `endpoint_dataset_resource_summary`, `endpoint_dataset_summary`, `endpoint_dataset_issue_type_summary` | Endpoint, Endpoint Health, Task Summary |
| `digital-land` | `resource_endpoint`, `log`, `converted_resource` | Resources, Collect Log, Convert Status |
| `{dataset}` (e.g. `conservation-area`) | `fact_resource`, `issue`, `column_field` | Facts, Issues, Column Field Log |

The `performance` tables are built from the same parquet files that previously backed the pipeline internal API's `/performance` endpoints.

Nodes with a light red background are Datasette-backed. The `i` badge on each node shows which API it uses and the endpoint template.

---

## How data flows

A `GraphSyncer` component sits inside the React Flow provider and watches the node graph. Whenever a node updates its data (e.g. the Endpoint node resolves a resource hash), the syncer propagates relevant fields one hop downstream through the edges — `resource_hash`, `dataset`, `fact_hashes`, `selected_fact`, and `entity`. Each downstream node reacts to its incoming data and fires its own API call.

This means the entire pipeline updates automatically when you change the endpoint URL.

---

## Running locally

Requires [Bun](https://bun.sh).

```bash
bun install
bun run dev
```

The Platform API and Datasette are called directly. Set `VITE_DATASETTE_URL=/datasette` to route Datasette through the Vite dev proxy instead.

Entity provenance files are fetched through the `/files` Vite proxy in dev, because `files.planning.data.gov.uk` doesn't send CORS headers. Override with `VITE_FILES_URL`.

Run the unit tests with:

```bash
bun test
```

---

## Deploying

```bash
bun run deploy
```

This builds the app and pushes the `dist` folder to the `gh-pages` branch, which GitHub Pages serves at:
**https://digital-land.github.io/planning-data-flow/**

> **Note:** Entity search won't load on the live site until `files.planning.data.gov.uk` sends `Access-Control-Allow-Origin` for `entity-provenance/*`. In production the app requests that host directly, so no code change is needed once CORS is enabled.


---

## Stack

- [React](https://react.dev) + [TypeScript](https://www.typescriptlang.org)
- [React Flow (@xyflow/react)](https://reactflow.dev)
- [Vite](https://vite.dev)
- [Bun](https://bun.sh)
