# Agentic Engineering Playbook

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/beaglecoder/agentic-engineering-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/beaglecoder/agentic-engineering-playbook/actions/workflows/ci.yml)

**English** · [Español](README.es.md)

The playbook for the **one-person company**: you and a team of AI agents build and run a complete platform (web, backend and, if the product needs it, mobile and desktop) on Cloudflare and Neon.

Copy it into an empty repo and it brings what every project otherwise decides from scratch:

- **The infrastructure.** One, defined up front: secure from day one, ready to scale, free to start and pay as you grow.
- **The code.** A working starter (website, admin panel, API and database) with the architecture and patterns already decided.
- **The process.** Business first, then architecture; then every feature from issue to production, with roles, review, tests and versions.
- **The setup.** An agent takes you from empty accounts to your first feature ready to build.

You decide and approve; the agents do the work. Every project is built the same way, any agent knows how to work in it, and nothing is improvised. More people can join: the process stays the same.

![Infrastructure on Cloudflare](playbook/assets/infrastructure.svg)

**In this README:** [Get started](#get-started) · [The steps](#the-steps) · [Stack and processes](#stack-and-processes) · [How work flows](#how-work-flows) · [Where things are](#where-things-are)

## Get started

```bash
git clone https://github.com/beaglecoder/agentic-engineering-playbook my-project
cd my-project
claude
```

and type **start**. That's it. You can also click **Use this template** on GitHub and do the same in your new repo.

From there the agent guides you **one step at a time**. It does what it can through CLI and MCP, and tells you exactly what to click for the parts that are yours; with [Claude in Chrome](https://claude.com/chrome) it helps you in the browser. It verifies every step before moving on and records it in `SETUP_STATUS.md`. If you stop, type **start** again and it picks up where it left off. It never creates accounts, approves permissions, pays or writes secrets for you.

Want to see it working first? Type **quick mode**: the starter running on `*.workers.dev` in about 30 minutes, without Linear, Sentry, Neon or a domain.

**You need** Claude Code (a paid Claude plan or API credits: it is the main cost), Node 22, git, `gh` and bash (macOS, Linux or WSL), plus free accounts on GitHub, Cloudflare, Neon, Linear and Sentry. A domain is optional. Details in the [FAQ](playbook/FAQ.md).

> The detailed docs are in Spanish. The agent reads them for you and talks to you in your language.

## The steps

> **Rule: no development without business discovery and an agreed architecture.** First the accounts, then the business problem, then the architecture, and only then the setup and the code.

0. **Accounts.** GitHub, Linear, Cloudflare, Neon and Sentry. You sign up and accept the terms; the agent guides you and then connects everything.
1. **Business discovery.** What problem it solves, for whom and what it must cover. It asks for the documents you have and asks about the rest.
2. **Architecture.** You choose from the [proposed templates](playbook/architecture/TEMPLATES.md) (website, back office, mobile, desktop, combined), with the frontend framework, the Cloudflare pieces and the [optional providers](playbook/architecture/PROVIDERS.md). It produces the architecture document and ADR `0001`.
3. **GitHub and the code.** Repo, `develop` (dev) and `main` (prod) branches, and the monorepo from the [starter](playbook/starter/STARTER.md).
4. **Linear.** Workspace, states, labels, standard views and the GitHub connection.
5. **Sentry.** Projects and the alert that turns every new error into a Linear issue.
6. **Cloudflare and Neon.** Workers, prod on your domain and dev as each Worker's `dev` Preview, databases and Hyperdrive, secrets and the health check.
7. **CI/CD.** Ready-to-copy workflows (checks, migrations, tagged versions and deploy verification), local hooks and Playwright.
8. **In-app feedback** (optional).
9. **Notion** for public docs, if needed.
10. **Agents.** Claude Code with its skills, and the starting documents updated with what was configured.
11. **Test cycle.** A small feature goes all the way to prod, plus a test error from Sentry to Linear.
12. **Ready to build.** The first feature has its approved spec in Todo.

**After setup**
- Each task is taken by the right role ([`TEAM.md`](playbook/team/TEAM.md)), with its skill loaded.
- Every change goes through role-based code review, once and all together before prod: everything since the last release. Dev changes aren't reviewed one by one; new migrations are tested against a database before the push.
- New production errors reach Linear from Sentry; `/health` tells which version is running; a bad release goes back with `wrangler rollback` and a `git revert`.
- To bring in a new version of the playbook, say **update the playbook**: the agent brings what is new without touching what is yours.

## Stack and processes

**Stack**
- Frontend: React or Vue (Vite + TypeScript), chosen per product, on Cloudflare Workers with static assets. Mobile and desktop when the product needs them.
- Backend: Cloudflare Workers with Hono, Cron Triggers, Queues, R2 and Durable Objects.
- Data: Neon Postgres (pgvector + RLS) through Hyperdrive. Auth: Neon Auth; the API checks the JWT with `jose`.
- Tooling: npm workspaces and Turborepo, GitHub Actions, Playwright and Sentry.
- Work: Linear (one workspace per project) for issues, specs, states and time. Public docs in Notion.

**Processes it solves**
- Separate dev and prod: a push to `develop` deploys dev; a single PR `develop → main` ships prod as version `vX.Y.Z`, with tag, changelog, migration, verification and rollback.
- Secure by default: every API route needs a session, data is protected with RLS and secrets never go in the code.
- Nothing broken reaches the repo: lint, typecheck and tests run before every commit and push, and again in CI.
- Role-based code review: nobody reviews their own code.
- Specs written by the agents as Linear documents: you only review and approve them.
- The right model for each role and phase: a high level to define the work, lighter models to build it in small pieces.
- Time logged on every issue, which adds up to a monthly hours report.

**What it costs.** Infrastructure starts at **0**: dev always, and prod while it fits the free plans. After that you pay as you grow. The main cost is the agent. Details: [`COSTS.md`](playbook/architecture/COSTS.md).

> **If your stack is different**, the playbook does not apply as is: adapt the guidelines and the skills first.

## How work flows

Every piece of work is a Linear issue. You approve what gets built and what goes to production; the agents do the rest.

![End-to-end development flow](playbook/assets/linear-flow.svg)

## Where things are

| To… | Read |
|---|---|
| Let any agent know how to work | [`AGENTS.md`](AGENTS.md) |
| Start a project | Say **start** in Claude Code ([`GUIDED_SETUP.md`](playbook/setup/GUIDED_SETUP.md)), or by hand with [`GETTING_STARTED.md`](playbook/setup/GETTING_STARTED.md) |
| See the starting code | [`STARTER.md`](playbook/starter/STARTER.md) |
| Stack, patterns, security, deploys and conventions | [`ENGINEERING_GUIDELINES.md`](playbook/guidelines/ENGINEERING_GUIDELINES.md) |
| Branches, dev and prod, CI/CD, versions and rollback | [`CI_CD.md`](playbook/setup/CI_CD.md) |
| Choose a project's architecture | [`TEMPLATES.md`](playbook/architecture/TEMPLATES.md) and [`PROVIDERS.md`](playbook/architecture/PROVIDERS.md) |
| Know what it costs | [`COSTS.md`](playbook/architecture/COSTS.md) |
| Roles and code review | [`TEAM.md`](playbook/team/TEAM.md) and [`CODE_REVIEW.md`](playbook/team/CODE_REVIEW.md) |
| Requirements, common questions, errors and glossary | [`FAQ.md`](playbook/FAQ.md) |

## Contributing

Improvements are welcome, especially the ones that come from a real project: [`CONTRIBUTING.md`](CONTRIBUTING.md). What is pending is in the [`ROADMAP.md`](ROADMAP.md), and what changed in the [`CHANGELOG.md`](CHANGELOG.md). Vulnerabilities: [`SECURITY.md`](SECURITY.md).

License: [MIT](LICENSE).
