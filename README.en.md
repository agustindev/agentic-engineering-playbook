# Agentic Engineering Playbook

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/beaglecoder/agentic-engineering-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/beaglecoder/agentic-engineering-playbook/actions/workflows/ci.yml)

[Español](README.md) · **English**

> **The detailed docs are in Spanish; the agent talks to you in your language.** This page covers what you need to decide and get started. Everything else (guidelines, setup guides, skills) is in Spanish, and the agent reads it for you.

The playbook for the **one-person company**: you and a team of AI agents build and run a complete web product on Cloudflare and Neon, with scalable and secure infrastructure, defined architecture and patterns, a dev-and-prod process, and operations (errors, logs, support) from day one. You decide and approve; the agents do the work. It starts at zero cost and grows with the product.

Copy it into a repo and it brings what every project otherwise decides from scratch: infrastructure, development process, account setup, CI/CD and operations.

**Who it is for**
- **The one-person company** (the ideal case): one person with product judgment who wants a product in production, maintained and scalable, without hiring a team or designing a process from zero. The agents cover the roles (product, design, architecture, development, QA, security, DevOps, review); you are the one who decides.
- **Small teams** (2 to 5 people): the same process works with more people; each person works with their own agents, under the same rules (issues, review, tests, releases).
- **Agencies building several products**: every project comes out the same, each with its own repo, Linear and accounts.

**Who it is not for**
- Large teams that already have their own platform, process and infrastructure team.
- Stacks other than Cloudflare Workers + Postgres (Neon). It can be adapted, but you would rewrite the guidelines and skills.

**What makes it different.** It is not a list of tips: it is a process the agents run. There is one Claude Code skill per role (Product Owner, UX/UI, Architect, Frontend, Backend, Data, QA, Security, DevOps, Code Reviewer), rules enforced by hooks, a guided setup that verifies every step, and a cost that starts at zero.

## What you get

- **A working monorepo** from the starter (`playbook/starter/`): `site` (public web), `backoffice` (internal panel), `api` (Hono on Workers) and `packages/db` (schema, migrations and RLS), with an end-to-end “tasks” example.
- **Two separate environments.** Dev: the `dev` Worker Preview of each Worker, published on every push to `develop`. Prod: your domain (or `*.workers.dev`), updated only through the `develop → main` PR.
- **Automatic CI/CD:** checks on every push, dev and prod migrations, a `vX.Y.Z` version with tag and Release on every production release, a health check of the deploy, and a documented rollback.
- **A database with row-level security** (RLS) on Neon, reached through Hyperdrive, with one project for dev and one for prod.
- **Login with Neon Auth**, verified in the API against its JWKS.
- **Linear set up** with states, labels, views and specs, and **Sentry** sending every new production error to Linear.
- **A team of ten agents** ready to pick up issues, with mandatory review by role and time tracking.
- **A setup log** (`SETUP_STATUS.md`) recording what was done, when, and how it was verified.

**How long it takes** (an estimate; it depends on which accounts you already have and whether you buy a domain):
- **Quick path:** about 30 to 60 minutes to see the starter live on `workers.dev`.
- **Full setup:** one or two working days, including business discovery, architecture, every account connected and a test cycle all the way to production.

**What it costs.** Infrastructure starts at **0**: dev is always free, and so is prod while it fits in the free plans (up to about 500 monthly active users under the guide's assumptions). After that you pay for usage. **The main cost is the agent:** Claude Code needs a paid Claude plan or API credits. Details (in Spanish): [`COSTOS.md`](playbook/architecture/COSTOS.md).

## Requirements

Before `git clone`:

| What | For | Notes |
|---|---|---|
| **Claude Code** | The agent that runs everything | With a paid Claude plan (Pro or Max) or API credits. This is the main cost. |
| **Node 22** | Build, tests and Wrangler | Pinned in `.nvmrc`. |
| **npm** (or pnpm) | Monorepo dependencies | npm by default. If the repo has `pnpm-lock.yaml`, pnpm is used: the lockfile decides. |
| **git** | Version control | — |
| **`gh`** (GitHub CLI) | Creating the repo, Environments and secrets | Signed in: `gh auth login`. |
| **`jq`** | Used by some scripts and hooks | Recommended; the hooks work without it. |
| **bash** | Setup scripts | macOS, Linux or WSL. **Native Windows is not supported.** |

**Accounts** (all have a free plan): GitHub, Cloudflare, Neon, Linear and Sentry. A domain is optional: without one, everything runs on `*.workers.dev`. You create the accounts and accept the terms; the agent guides you.

**Optional:** [Claude in Chrome](https://claude.com/chrome), so the agent can help you in the Cloudflare, GitHub, Linear and Sentry dashboards. Without it, it tells you what to click.

## Get started

### Try it in 30 minutes (quick mode)

```bash
git clone https://github.com/beaglecoder/agentic-engineering-playbook my-project
cd my-project
claude
```

and type **modo rápido** (quick mode). The agent deploys the starter to `workers.dev` with the bare minimum: no Linear, no Sentry, no Neon and no domain. It lets you see how it works before committing. When you want the full setup, say **start** and it continues from there.

### Full setup

Same beginning, but type **start** (or *iniciar*). The agent takes you from empty accounts to the first feature ready for development, **one step at a time**:

- It does what it can through the CLI (`gh`, `wrangler`, `neon`) or MCP (Linear, Sentry, Cloudflare, Neon). With Claude in Chrome connected, it helps you in the browser.
- For what is yours (creating accounts, approving permissions, paying, pasting secrets) it tells you exactly what to do. It never does those for you.
- It verifies each step before moving on and records it in `SETUP_STATUS.md`. If you stop, say **start** again and it picks up where it left off.
- If you cloned the playbook, it notices that `origin` points here and creates your project's repo in your account or organization. Your project is never pushed to this repo.

**Other ways to start**
- **With GitHub's “Use this template”**: create your repo from this one, clone it, run `claude` and type **start**.
- **In an existing repo:** open Claude Code there and type *“Bring the playbook from https://github.com/beaglecoder/agentic-engineering-playbook into this repo and then start”*.

### With another agent (Codex, Cursor…)

The entry point for any agent is [`AGENTS.md`](AGENTS.md): rules, team, workflow and how to adapt the Claude Code skills. The skills and hooks in `.claude/` are Claude Code specific; the git hooks (`.husky/`) and CI work with any agent.

## How it works

Linear state names are in English, as Linear shows them.

### Infrastructure

```mermaid
flowchart LR
    U(["Users"]) --> EDGE

    subgraph CF["Cloudflare"]
        EDGE["DNS, TLS, WAF,<br/>rate limiting, Turnstile"]
        SITE["site Worker<br/>static assets"]
        BO["backoffice Worker<br/>static assets"]
        API["api Worker<br/>Hono"]
        Q["Queues"]
        CRON["Cron Triggers<br/>health check and backup"]
        R2[("R2<br/>files and backups")]
        HD["Hyperdrive"]
    end

    subgraph NEON["Neon"]
        PG[("Postgres<br/>with RLS")]
        AUTH["Neon Auth"]
    end

    SENTRY["Sentry"] -->|"new error"| LINEAR["Linear"]

    EDGE --> SITE
    EDGE --> BO
    EDGE --> API
    SITE -->|"login"| AUTH
    BO -->|"login"| AUTH
    SITE -->|"fetch"| API
    BO -->|"fetch"| API
    API -->|"verifies the JWT"| AUTH
    API --> HD --> PG
    API --> R2
    API --> Q
    CRON --> API
    API -.->|"errors"| SENTRY
    SITE -.->|"errors"| SENTRY
```

Dev and prod are two complete, separate copies. Each Worker exists once and has two faces: **prod** (branch `main`, your domain or `<worker>.<subdomain>.workers.dev`) and the **`dev` Worker Preview** (branch `develop`, `dev-<worker>.<subdomain>.workers.dev`). Each environment has its own Neon project, Neon Auth, Hyperdrive, R2 bucket and queues. The daily database backup to R2 is turned on only once the product has grown.

### The path of a change

```mermaid
flowchart TD
    A["Commit on develop"] --> B["Local hooks<br/>lint, typecheck and tests of what changed"]
    B --> C["Code review of the diff, by role"]
    C --> D["git push to develop"]
    D --> E["GitHub Actions<br/>ci.yml and dev migrations"]
    D --> F["Workers Builds<br/>publishes the dev Preview of each app"]
    E --> G["dev: QA checks on dev-worker.workers.dev"]
    F --> G
    G --> H["npm run release<br/>version vX.Y.Z, CHANGELOG and PR develop → main"]
    H --> I["release-checks<br/>whole monorepo, build, db:check, audit, healthy dev"]
    I --> J{"The person approves<br/>and merges (merge commit)"}
    J --> K["Workers Builds: deploy to prod"]
    J --> L["release.yml<br/>migrates prod, tag vX.Y.Z, Release"]
    K --> M{"Prod healthy on vX.Y.Z?"}
    L --> M
    M -->|"yes"| N["Issues to Done"]
    M -->|"no"| O["Rollback: wrangler rollback,<br/>then git revert and a new version"]
```

Changes go straight to `develop`, without a PR. The only PR is `develop → main`, and the person merges it. Nobody uses `--no-verify`: the hooks block it.

### The team

```mermaid
flowchart TB
    P(["Person<br/>decides and approves"])

    subgraph DEF["Define"]
        PO["Product Owner"]
        UX["UX/UI"]
        AR["Architect"]
    end

    subgraph BUILD["Build"]
        FE["Frontend"]
        BE["Backend"]
        DA["Data"]
    end

    subgraph VER["Verify, in parallel"]
        CR["Code Reviewer"]
        SEC["Security"]
        QA["QA"]
        OPS["DevOps"]
    end

    P -->|"approves the spec: Todo"| DEF
    DEF -->|"spec and small pieces"| BUILD
    BUILD -->|"diff with green checks"| VER
    VER -->|"approved: push to develop"| P
```

The person approves specs, cancels what will not be done, asks for the production release and merges the `develop → main` PR. Agents never approve their own work.

| The change touches… | Reviewed by |
|---|---|
| Any code | Code Reviewer, always |
| Migrations, tables, RLS | Data (if not the author) and Security |
| Auth, permissions, files, secrets, public endpoints | Security |
| Structure, new infrastructure, guidelines | Architect |
| CI/CD, `wrangler.jsonc`, environments | DevOps |
| UI | UX/UI |
| User-visible behavior | QA, on dev |

### An issue's flow in Linear

```mermaid
stateDiagram-v2
    state "In Progress" as InProgress
    state "In Review" as InReview
    state "In QA" as InQA

    [*] --> Triage: idea, request or Sentry bug
    Triage --> Backlog: the PO accepts to look at it
    Backlog --> Refinement: PO, UX/UI and Architect write the spec
    Refinement --> Todo: the person approves the spec
    Todo --> InProgress: an agent picks it up
    InProgress --> InReview: local checks green
    InReview --> InProgress: changes requested
    InReview --> InQA: approved and pushed to develop
    InQA --> InProgress: QA finds a problem
    InQA --> Done: develop merged into main, in prod
    Triage --> Canceled: the person cancels
    Backlog --> Canceled: the person cancels
    Refinement --> Canceled: the person cancels
    Done --> [*]
    Canceled --> [*]
```

Only the person moves issues to `Todo`, and agents only pick up issues in `Todo`. **Done** means “in production”.

## FAQ

**Do I need a domain?** No. Dev always lives on `*.workers.dev`, and prod can too until you launch with your own brand (about 10 USD per year).

**npm or pnpm?** npm by default. If the repo has `pnpm-lock.yaml`, scripts and hooks use pnpm. Do not mix both lockfiles.

**Can I use it without Linear?** Not today: Linear is part of the process (issues, specs, states, approvals and time). Quick mode works without Linear for trying things out. A GitHub Issues mode is on the [roadmap](ROADMAP.md).

**Does it work on Windows?** With WSL, yes. Not on native Windows: scripts and hooks are bash.

**How much does Claude cost?** Claude Code needs a paid Claude plan or API credits, and it is the project's main cost. Check current prices at [claude.com/pricing](https://claude.com/pricing).

**How do I update the playbook in my project?** Say **actualizar el playbook** (update the playbook). The agent fetches the latest tag, replaces what belongs to the playbook and leaves what belongs to your project untouched.

**Something failed during setup.** Ask the agent to look up the symptom in the known-error tables (in Spanish): [`WRANGLER_Y_NEON.md`](playbook/setup/WRANGLER_Y_NEON.md#3-trampas-que-ya-nos-pasaron), [`CI_CD.md`](playbook/setup/CI_CD.md#12-problemas-típicos) and [`CLOUDFLARE_WORKERS_BUILDS.md`](playbook/setup/CLOUDFLARE_WORKERS_BUILDS.md#6-errores-típicos-y-cómo-se-ven). If it is not there, [open an issue](https://github.com/beaglecoder/agentic-engineering-playbook/issues/new/choose).

## Versions

The playbook is versioned with `vN` tags (the first published one is **`v35`**), each with an entry in [`CHANGELOG.md`](CHANGELOG.md). Projects move to the latest tag by saying **actualizar el playbook** (update the playbook).

## Contributing

Improvements are welcome, especially those that come from a real project: a step that failed, an error and its fix, a missing script. You can write issues and PRs in English; the docs themselves are kept in Rioplatense Spanish. How to propose changes and bring a generic improvement back from your project: [`CONTRIBUTING.md`](CONTRIBUTING.md). Open items: [`ROADMAP.md`](ROADMAP.md). Vulnerabilities: [`SECURITY.md`](SECURITY.md). Code of conduct: [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

Licensed under [MIT](LICENSE), docs and code alike.
