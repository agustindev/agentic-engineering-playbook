#!/usr/bin/env node
// Plantilla del playbook (guidelines, sección 8.7; guía en playbook/setup/VERSIONES.md).
// Se copia al proyecto como `tools/release.mjs` y se expone en el package.json de la raíz:
// "release": "node tools/release.mjs". Funciona igual con pnpm y con npm. Necesita `git` y `gh`.
//
// Una versión es un pase a prod: el PR `develop → main`.
//
//   pnpm release          En develop, al día con origin: calcula la versión nueva, crea la rama
//                         `release/vX.Y.Z`, escribe package.json y CHANGELOG.md, commitea
//                         `chore(release): vX.Y.Z`, sube la rama y abre el PR a develop.
//   pnpm release --pr     En develop, después de mergear ese PR: abre (o actualiza) el PR
//                         develop → main con el changelog de la versión.
//   node tools/release.mjs --check   CI del PR a main: la versión de package.json es mayor que el
//                                    último tag, CHANGELOG.md tiene su sección y no hay cambios
//                                    después de la versión.
//   node tools/release.mjs --notes   Imprime la sección del CHANGELOG de la versión actual (el
//                                    workflow `release` la usa para el Release de GitHub).
//
// Cuánto sube (Conventional Commits, mirando los commits de develop que no están en main):
// `!` o BREAKING CHANGE → major; algún `feat` → minor; si no → patch. La primera versión es 1.0.0.
// Si develop ya tiene una versión sin salir (por ejemplo, entraron cambios después de armarla),
// `pnpm release` la vuelve a calcular y reemplaza su sección del CHANGELOG.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const run = (cmd, args) =>
  execFileSync(cmd, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
const fail = (msg) => {
  console.error(`release: ${msg}`);
  process.exit(1);
};

const FIRST_VERSION = "1.0.0";
const PACKAGE = `${root}/package.json`;
const LOCK = `${root}/package-lock.json`; // solo con npm; pnpm-lock.yaml no guarda la versión de la raíz
const CHANGELOG = `${root}/CHANGELOG.md`;
const HEADER =
  "# Changelog\n\nCada versión es un pase a prod (PR `develop → main`). Lo escribe `tools/release.mjs`: no se edita a mano.\n";
const RELEASE_SUBJECT = /^chore\(release\): v\d+\.\d+\.\d+/;
const args = process.argv.slice(2);

const parse = (v) => v.replace(/^v/, "").split(".").map(Number);
const greater = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};
const currentVersion = () => JSON.parse(readFileSync(PACKAGE, "utf8")).version ?? null;

/** Último tag de versión (`vX.Y.Z`) del repo, o null si todavía no hay ninguno. */
function lastTag() {
  const tags = git("tag", "--list", "v*", "--sort=-v:refname")
    .split("\n")
    .filter((t) => /^v\d+\.\d+\.\d+$/.test(t));
  return tags[0] ?? null;
}

/** Posición de la sección `## vX.Y.Z` en el CHANGELOG: [inicio, fin), o null si no está. */
function sectionRange(text, version) {
  const start = text.search(new RegExp(`^## v${version.replaceAll(".", "\\.")} `, "m"));
  if (start === -1) return null;
  const bodyStart = text.indexOf("\n", start) + 1;
  const next = text.slice(bodyStart).search(/^## v\d/m);
  return [start, next === -1 ? text.length : bodyStart + next];
}

/** Cuerpo de la sección de una versión en el CHANGELOG, sin el título; null si no está. */
function changelogSection(version) {
  if (!existsSync(CHANGELOG)) return null;
  const text = readFileSync(CHANGELOG, "utf8");
  const range = sectionRange(text, version);
  if (!range) return null;
  return text.slice(text.indexOf("\n", range[0]) + 1, range[1]).trim();
}

/** Commits de develop (HEAD) que no están en main, sin merges, del más nuevo al más viejo. */
function pendingCommits(base) {
  const SEP = "\u001f";
  return git("log", "--no-merges", "--topo-order", `--format=%s${SEP}%b${SEP}%h%x1e`, `${base}..HEAD`)
    .split("\u001e")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const [subject, body, hash] = c.split(SEP);
      return { subject: subject.trim(), body: body.trim(), hash: hash.trim() };
    });
}

/** Valida que HEAD sea una versión lista para prod. Devuelve el texto del error o null. */
function checkVersion(base) {
  const version = currentVersion();
  const tag = lastTag();
  if (!version) return 'package.json no tiene "version": corré `pnpm release` en develop.';
  if (tag && !greater(version, tag)) {
    return `la versión ${version} no es mayor que la última (${tag}). Corré \`pnpm release\` en develop.`;
  }
  if (!changelogSection(version)) return `CHANGELOG.md no tiene la sección "## v${version}". Corré \`pnpm release\`.`;
  // Lo que entró a develop después del commit de la versión no está en el changelog.
  const commits = pendingCommits(base);
  const after = commits.findIndex((c) => RELEASE_SUBJECT.test(c.subject));
  if (after === -1) return `develop no tiene el commit "chore(release): v${version}". Corré \`pnpm release\`.`;
  if (after > 0) {
    const list = commits.slice(0, after).map((c) => `  - ${c.subject} (${c.hash})`).join("\n");
    return `hay cambios en develop después de v${version} que no están en el changelog:\n${list}\nCorré \`pnpm release\` de nuevo.`;
  }
  console.log(`release: v${version} (última: ${tag ?? "ninguna"}) ✔`);
  return null;
}

/** En develop, sin cambios sin commitear y al día con origin. */
function requireCleanDevelop() {
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== "develop") fail("se corre en la rama develop.");
  if (git("status", "--porcelain")) fail("hay cambios sin commitear.");
  git("fetch", "--quiet", "--tags", "origin", "develop", "main");
  if (git("rev-parse", "HEAD") !== git("rev-parse", "origin/develop")) {
    fail("develop no está igual a origin/develop: hacé pull primero.");
  }
}

// ── --notes: para el workflow `release` ──

if (args.includes("--notes")) {
  const version = currentVersion();
  const notes = version && changelogSection(version);
  if (!notes) fail(`CHANGELOG.md no tiene la sección de v${version}`);
  console.log(notes);
  process.exit(0);
}

// ── --check: CI del PR a main ──

if (args.includes("--check")) {
  const error = checkVersion("origin/main");
  if (error) fail(error);
  process.exit(0);
}

// ── pnpm release --pr: abre el PR develop → main ──

if (args.includes("--pr")) {
  requireCleanDevelop();
  const error = checkVersion("origin/main");
  if (error) fail(error);
  const version = currentVersion();
  const title = `chore(release): pase a prod de v${version}`;
  const body =
    `Pase a prod de **v${version}**. Se mergea con **merge commit**, no con squash (guidelines, sección 8.7). ` +
    `Al mergear, el workflow \`release\` crea el tag \`v${version}\` y su Release en GitHub.\n\n${changelogSection(version)}`;
  const open = run("gh", ["pr", "list", "--base", "main", "--head", "develop", "--state", "open", "--json", "number", "--jq", ".[0].number"]);
  if (open) {
    run("gh", ["pr", "edit", open, "--title", title, "--body", body]);
    console.log(`release: PR #${open} develop → main actualizado con v${version}.`);
  } else {
    const url = run("gh", ["pr", "create", "--base", "main", "--head", "develop", "--title", title, "--body", body]);
    console.log(`release: PR develop → main de v${version}: ${url}`);
  }
  process.exit(0);
}

// ── pnpm release: arma la versión en una rama y abre el PR a develop ──

requireCleanDevelop();

// Commits que van a prod: los de develop que no están en main, sin merges ni versiones anteriores.
const commits = pendingCommits("origin/main").filter((c) => !RELEASE_SUBJECT.test(c.subject));
if (commits.length === 0) fail("develop no tiene nada nuevo respecto de main.");

const tag = lastTag();
let version;
if (!tag) {
  version = FIRST_VERSION;
} else {
  const [major, minor, patch] = parse(tag);
  const breaking = commits.some((c) => /^\w+(\(.+\))?!:/.test(c.subject) || /BREAKING[ -]CHANGE/.test(c.body));
  const feat = commits.some((c) => /^feat(\(.+\))?!?:/.test(c.subject));
  version = breaking ? `${major + 1}.0.0` : feat ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
}

const groups = [
  ["Nuevo", (s) => /^feat/.test(s)],
  ["Arreglos", (s) => /^fix/.test(s)],
  ["Otros cambios", () => true],
];
const used = new Set();
const sections = groups
  .map(([title, match]) => {
    const items = commits.filter((c) => !used.has(c) && match(c.subject));
    items.forEach((c) => used.add(c));
    return items.length ? `### ${title}\n\n${items.map((c) => `- ${c.subject} (${c.hash})`).join("\n")}` : "";
  })
  .filter(Boolean)
  .join("\n\n");

const branch = `release/v${version}`;
if (git("branch", "--list", branch) || git("ls-remote", "--heads", "origin", branch)) {
  fail(`ya existe la rama ${branch} (local o en origin): si es de un intento anterior, borrala y volvé a correr.`);
}
git("switch", "--quiet", "-c", branch);

// CHANGELOG.md: la sección nueva arriba. Si develop tenía una versión sin salir, se reemplaza su sección.
const d = new Date();
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let previous = existsSync(CHANGELOG) ? readFileSync(CHANGELOG, "utf8").replace(HEADER, "") : "";
const pending = currentVersion();
if (pending && (!tag || greater(pending, tag))) {
  const range = sectionRange(previous, pending);
  if (range) previous = previous.slice(0, range[0]) + previous.slice(range[1]);
}
previous = previous.trim();
writeFileSync(CHANGELOG, `${HEADER}\n## v${version} (${today})\n\n${sections}\n${previous ? `\n${previous}\n` : ""}`);

// package.json (y package-lock.json con npm): "version" después de "name".
const pkg = JSON.parse(readFileSync(PACKAGE, "utf8"));
delete pkg.version;
const ordered = pkg.name ? { name: pkg.name, version, ...pkg } : { version, ...pkg };
writeFileSync(PACKAGE, `${JSON.stringify(ordered, null, 2)}\n`);
const files = ["package.json", "CHANGELOG.md"];
if (existsSync(LOCK)) {
  const lock = JSON.parse(readFileSync(LOCK, "utf8"));
  lock.version = version;
  if (lock.packages?.[""]) lock.packages[""].version = version;
  writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
  files.push("package-lock.json");
}

git("add", ...files);
git("commit", "--quiet", "-m", `chore(release): v${version}`);
git("push", "--quiet", "-u", "origin", branch);

const title = `chore(release): v${version}`;
const body =
  `Versión **v${version}**: \`package.json\` y \`CHANGELOG.md\`. Después de mergear (squash, con este título), ` +
  `\`pnpm release --pr\` en develop abre el PR develop → main.\n\n${sections}`;
const url = run("gh", ["pr", "create", "--base", "develop", "--head", branch, "--title", title, "--body", body]);
console.log(`release: v${version} lista en ${branch}; PR a develop: ${url}`);
