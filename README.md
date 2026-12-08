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

## Data sources

Each node is backed by one of two APIs:

| API | Used for |
|---|---|
| [Planning Data Platform](https://www.planning.data.gov.uk) | Fact, entity and task lookups |
| [Datasette](https://datasette.planning.data.gov.uk) | Everything else (see below) |

Both send `Access-Control-Allow-Origin: *`, so the browser calls them directly.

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

Both APIs are called directly. Set `VITE_DATASETTE_URL=/datasette` to route Datasette through the Vite dev proxy instead.

---

## Deploying

```bash
bun run deploy
```

This builds the app and pushes the `dist` folder to the `gh-pages` branch, which GitHub Pages serves at:
**https://pooleycodes.github.io/planning-data-flow/**


---

## Stack

- [React](https://react.dev) + [TypeScript](https://www.typescriptlang.org)
- [React Flow (@xyflow/react)](https://reactflow.dev)
- [Vite](https://vite.dev)
- [Bun](https://bun.sh)
