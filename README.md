# Agentic AI Enterprise Playground

A governed, multi-model AI workbench for enterprises: one place to experiment with frontier models, run and adapt agent blueprints, take an agent from idea to a cloud deployment, and see every token, hour and dollar spent along the way.

Built on Azure-ready foundations (Next.js, FastAPI, LangGraph, LiteLLM, Postgres with pgvector) and designed to plug into an existing Microsoft Entra ID tenant. Every capability is metered, policy-checked and budget-gated, so the same environment can serve a five-person pilot and a five-thousand-person rollout.

<p align="center">
  <img src="docs/images/home-live.png" alt="Console home with live ledger" width="820">
</p>

## Why it exists

Enterprises adopting generative AI tend to end up with the same four problems: many disconnected model subscriptions, no single view of usage and cost, no safe path from a chat prompt to a production agent, and no way to see which teams are actually gaining time. This product answers all four in a single, opinionated surface.

| Need | What the playground provides |
| --- | --- |
| Multi-model access | A governed catalog of 30 models across eleven providers (Anthropic, OpenAI, Azure OpenAI, Google, DeepSeek, NVIDIA NIM with Nemotron and Hermes, Mistral, xAI, Groq, Cohere, Hugging Face) with live prices and lifecycle state. People bring their own keys from a Keys drawer, as in the OpenAI or Claude playgrounds; platform keys stay hidden. |
| Security and governance | Entra ID sign-in, role-based model policies, per-user and pooled budgets with alerts and hard stops, and an internal-key boundary between web and API. |
| Bring your own SDK | An OpenAI-compatible gateway with policy, budget, Smart routing, key resolution and metering; every framework project points at it and runs in the sandbox; built-in tools for wizard agents; six platform agents; a Traces page; how-to panels on every major page. See [docs/AGENTS.md](docs/AGENTS.md). |
| MCP Marketplace and Popular Git repos | 7,547 MCP servers with ready-made configuration for Claude Desktop, Claude Code, Cursor, VS Code, Copilot Studio, Langflow and n8n, the playground itself as a server, and a curated catalogue of the repositories behind the playground with stars and licences. See [docs/MARKETPLACE.md](docs/MARKETPLACE.md). |
| Cloud platforms | Microsoft Foundry, AWS Bedrock AgentCore, Google Cloud Agent Runtime and Anthropic Managed Agents with portal links, CLI sign-in commands, framework fit, and a step-by-step deploy guide per blueprint, framework and model (gateway or native). See [docs/CLOUD_PLATFORMS.md](docs/CLOUD_PLATFORMS.md). |
| Two ways to build | Every blueprint is a Gen AI or an Agentic AI blueprint with a low-code track (an importable Langflow flow, an importable n8n workflow, a Copilot Studio recipe with a workflow node map) and a code track. See [docs/LOW_CODE.md](docs/LOW_CODE.md). |
| Runnable notebooks | A gallery of getting-started notebooks and one MVP notebook per blueprint, each executing end to end on mock data in the browser or in a server sandbox, with package installs and links to GPU compute. See [docs/NOTEBOOKS.md](docs/NOTEBOOKS.md). |
| Cost management | A ledger that records every call with tokens, cached tokens, latency, cost and which key paid, and a cockpit that slices it by day, department, user, feature, model, provider, key source, blueprint and conversation, drills from any row to the raw ledger calls, splits tokens into input, output and cached, and exports CSV. |
| Design overview | The two-page design document for decision makers: layers, the run lifecycle, every agent behind the scenes, every page, security and deployment, with animated diagrams. See [docs/DESIGN.md](docs/DESIGN.md), or the print edition [docs/DESIGN.pdf](docs/DESIGN.pdf) (`npm run design:pdf` regenerates it). |
| Documentation hub | Every guide in this folder served inside the product with search, a table of contents, page how-tos and images, so nothing links to the repository; the guides are mirrored into the API image by `npm run sync:docs` and a test fails on drift. |
| Datasets | Eight synthetic mock sets with columns, provenance, downloads and notebook snippets, plus curated trusted public sources (Kaggle, Hugging Face, UCI, OpenML, Data.gov, World Bank and more) with their loaders. See [docs/DATASETS.md](docs/DATASETS.md). |
| Smart spend | A deterministic router that classifies each prompt into Economy, Workhorse or Premium and records the savings against a premium baseline. |
| Agent building | Six runnable domain blueprints on a LangGraph runtime with checkpoints, human review gates and resumable runs, plus a catalog of 175 imported and authored agent definitions. |
| From playground to production | Any blueprint renders into an OpenAI Agents SDK, LangGraph, CrewAI, Microsoft Agent Framework or Google ADK project, with deploy scripts for Azure AI Foundry, Anthropic Managed Agents, AWS AgentCore and Google Agent Engine. |
| Notebooks | Every run, conversation and blueprint opens as a Jupyter notebook in the browser, with a metered server sandbox for real packages. |
| Low-code path | A six-field wizard that creates an agent and exports a Microsoft 365 declarative agent manifest for Copilot Studio. |
| Connectors | A governed snapshot of the official MCP registry with admin approval, live connection tests, and the playground itself exposed as an MCP server for Claude Desktop, Cursor and VS Code. |
| Knowledge | Knowledge Spaces over documents, pages, datasets and repositories with hybrid retrieval, cited answers, and a code map drawn as a graph. |
| Skills | 338 SKILL.md packs, searchable and attachable to any agent, shipped with every generated project. |
| Evaluate | Golden sets built in a guided wizard, deterministic checks plus a model-graded rubric, gates, nightly canaries with drift detection and automatic rollback, and a five-level hardening ladder lit only by evidence. |
| Community | A showcase with outcomes, likes and comments, challenges judged by the evaluation engine, twelve evidence-based achievements, and leaderboards by person and department. |
| Adoption | Hours per feature from ledger sessions, cost per outcome, estimated hours saved with visible assumptions, an ROI matrix by department, and a digest written by a platform agent. |

## White-label editions and My Work

**White label.** The web app is branded per client from one file, `apps/web/src/lib/brand.ts`, with the artwork in `apps/web/public/brands/<id>/`. This build ships the **WNS edition**: the WNS logo in the sidebar and on sign-in (light and dark artwork), WNS orange as the accent colour, the WNS favicon, and "WNS Agentic AI Playground" in every page title. The edition is chosen at build time with `NEXT_PUBLIC_BRAND` (`wns` by default; `default` for the unbranded product; the web Dockerfile takes it as a build argument). Adding a client is a new entry in `brand.ts`, a folder of logos and, optionally, a colour block keyed on `html[data-brand="<id>"]` in `globals.css`.

**My Work** (`Home → My work`, and a strip at the top of the console) shows what the signed-in person did, from their own ledger rows only: the notebooks they opened and ran with the time spent in each, the blueprints they ran and how those runs ended, time per feature, cost per day, models and conversations, estimated time saved, and the budget they have left this month (cap, spent, forecast, per-day allowance, department pool). It needs no directory or Work IQ access. Admins and champions can switch the view to any colleague. API: `GET /v1/me/work?days=30[&user_id=]`, `GET /v1/me/people`.

**Google sign-in and approvals.** Set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` and the sign-in page offers Google. With `PLAYGROUND_APPROVAL_REQUIRED=true`, a new account is held as pending, an access request is e-mailed to `PLAYGROUND_APPROVAL_EMAIL` with a signed 14-day link to approve or reject (and a role), the request also shows in the bell and under Admin → Users, and the person is e-mailed the decision. Mail goes through any SMTP server (`PLAYGROUND_SMTP_*`; for Gmail use smtp.gmail.com, port 587 and an app password).

**App analytics** (`Operate → App analytics`, admins and champions): every page view is a hit (path, time, browser, device, and who when signed in; anonymous visitors by a first-party cookie), plus every sign-in and held sign-in. It shows views and visitors per day, top pages, the most active people, the hours people use the app, devices and browsers, referrers and the sign-in log.

**Updating a running deployment** without touching the database or secrets: `infra/update.sh <resource-group> [prefix]` builds both images, rolls them out and sets only the settings you pass (see the header of the script).

## What is in the box

The application is organised into seven sections, laid out the way a cloud console is.

| Section | Pages | Status |
| --- | --- | --- |
| Home | Console with credits, spend, tokens, hours, models used and a live ledger; Documentation hub | Live |
| Discover | Models, Blueprints, Frameworks, Low-code studios, Cloud platforms, MCP Marketplace, Popular Git repos, Skills | Live |
| Build | Playground, Agent Hub, Notebooks, Knowledge, Datasets | Live |
| Evaluate | Evals, Canary | Live |
| Operate | Runs, Traces, Cost, Adoption | Live |
| Community | Showcase, Challenges, Leaderboard | Live |
| Admin | Users, Policies, Budgets, Settings | Live |

See [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) for a step-by-step walk through every capability, [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the Azure topology, costs and the one-command deploy, [docs/SECURITY.md](docs/SECURITY.md) for the security model, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the pieces fit together, [docs/WORKFLOWS.md](docs/WORKFLOWS.md) for the user journeys and the build workflow, [docs/API.md](docs/API.md) for the API surface, and [docs/BATCHES.md](docs/BATCHES.md) for the delivery log.

## Architecture

![Architecture](docs/images/architecture.png)

![Workflow](docs/images/workflow.png)

## Screens

| | |
| --- | --- |
| ![Playground](docs/images/playground.png) Playground with streaming, parameters and code view | ![Compare](docs/images/compare.png) Four models side by side on the same prompt |
| ![Models](docs/images/models.png) Model catalog with prices, tiers and availability | ![Smart routing](docs/images/smart.png) Smart routing preview with the savings it will record |
| ![Cost cockpit](docs/images/cost.png) Cost cockpit across seven layers | ![Budgets](docs/images/budgets.png) Budgets with alerts at 50, 80 and 100 percent |
| ![Agent Hub](docs/images/agents.png) Agent Hub with runnable blueprints | ![Run graph](docs/images/run-graph.png) A run in flight with its graph and step trace |
| ![Review gate](docs/images/run-review.png) Human review gate that survives a restart | ![Catalog](docs/images/catalog.png) Blueprint catalog across six families |
| ![Notebook](docs/images/notebook.png) A blueprint opened as a notebook in the browser | ![Frameworks](docs/images/frameworks.png) The same agent rendered as a CrewAI project |
| ![Control room](docs/images/control-room.png) Any run as a control room: governed lanes, ledger, outcome | ![Adoption](docs/images/adoption.png) Adoption analytics with hours per feature and an ROI matrix |

## Quick start

Prerequisites: Node 22 or later, Python 3.12 and [uv](https://docs.astral.sh/uv/). Add provider keys to `.env` as platform keys, or add your own from the Keys drawer once signed in; without any key the offline provider answers deterministically at no cost.

```bash
git clone https://github.com/git-bonda108/Agentic-AI-enterprise-playground.git
cd Agentic-AI-enterprise-playground
npm run start:local
```

The launcher installs dependencies, builds the in-browser notebook runtime, seeds a demo tenant (ten people, a month of governed usage, runs, knowledge, evaluations, a canary, showcase posts and a judged challenge), starts the API on port 8000 and the web app on port 3000, and opens the browser. Add provider keys to `.env` for live models, or run `npm run start:offline`.

Sign in as Satya Bonda (administrator, password `playground`), or as any of the other nine seeded people to see different roles and departments.

| Script | Purpose |
| --- | --- |
| `npm run start:local` | Install, seed, start both services, open the browser |
| `npm run start:offline` | The same with the deterministic provider |
| `npm run seed:reset` | Rebuild the demo tenant |
| `npm run api`, `npm run dev` | Run the API or the web app on their own |
| `npm run diagrams` | Re-render the architecture diagrams |

To run fully offline, start the API with `PLAYGROUND_FAKE_LLM=true`. Every model becomes available and returns deterministic text, while the ledger, router, budgets and agent runtime behave exactly as they do with live providers.

## Testing

| Layer | Command | What it covers |
| --- | --- | --- |
| API | `cd apps/api && uv run pytest` | Ledger, streaming, a 100-prompt routing set, governance, agent golden cases, restart survival, catalog, notebooks, framework projects, deploy scripts, wizard |
| Web types and lint | `npm run typecheck && npm run lint` | Strict TypeScript and React Compiler rules |
| End to end | `npm run test:e2e` | Playwright against a production build and an offline API, including an axe accessibility pass |

The end-to-end suite starts its own API on port 8011 and web server on port 3101, with a fresh database every run.

## Repository layout

```
apps/
  web/            Next.js 16 application: sections, components, auth, API proxy, Playwright tests
  api/            FastAPI service: catalog, gateway, ledger, router, governance, agent runtime, faces
    app/agents/   LangGraph runtime, blueprint primitives, six domain blueprints, mock data, golden cases
    catalog/      Imported agent definitions (everything-claude-code, gstack, ruflo) as committed JSON
    scripts/      One-time importers that refresh the catalog from public repositories
    tests/        pytest suite
docs/             Architecture, workflows, delivery log, API reference, screenshots
infra/            docker-compose for Postgres with pgvector, Redis and the optional LiteLLM proxy
scripts/          JupyterLite build
```

## Design principles

- **Governed by default.** Nothing reaches a provider without a policy check, a budget check and a ledger row. There is no unmetered path.
- **Deterministic where it can be.** Routing, validation, citation checks and reconciliation logic are plain code. Models write narrative; code makes decisions.
- **Runnable, not documentary.** Every blueprint runs on mock data in one click, opens as a notebook, renders into five frameworks and ships with deploy scripts.
- **Portable.** SQLite on a laptop, Postgres with pgvector in a tenant; the same code, one environment variable apart.
- **Honest numbers.** Prices come from the providers' published sheets and are stored with the model, so the cost you see is the cost you will pay.

## Licences of imported material

The catalog includes agent definitions imported from public repositories, each stored with its source path, licence and link: everything-claude-code (MIT), gstack (MIT) and ruflo (MIT). Cloud sample mirrors reference the official AWS, Google and Microsoft samples. Model prices are taken from the providers' public pricing pages and dated in the catalog.

## Roadmap

Batches 0 to 9 built the product; Batch 10 added bring-your-own keys and thirteen more models. Batches 11 to 17 (runnable notebook MVPs, Gen AI and Agentic AI blueprints with low-code and code tracks, an MCP Marketplace and Popular Git repos, agents on every framework, cloud platform guides, datasets and deeper cost analytics, a documentation hub) are planned in [docs/BATCHES.md](docs/BATCHES.md).
