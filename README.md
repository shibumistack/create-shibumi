# create-shibumi

Scaffold a Bun full-stack app, Markdown blog, or static site as source you own, with no Shibumi runtime dependency.

Requires **Bun 1.4.4 or newer** and Git. Run `bun --version` to check or `bun upgrade` to update. The CLI exits before writing files on older Bun versions.

## Quick start

```sh
bun create shibumi@latest my-app
cd my-app
bun dev
```

Choose **Later** for deployment, then open <http://localhost:9001>. In the full-stack starter, click **Count** and reload to verify SQLite persistence. Docker and a VPS are only required when you deploy. For the full walkthrough, see the [quick start](https://shibumistack.dev/docs).

To add deployment to an existing project instead of scaffolding a new one:

```sh
bun create shibumi@latest .
```

## Templates

| Template | What it includes |
| --- | --- |
| `full-stack` | Bun, Hono, HTML, CSS, Alpine, Zod, Drizzle + SQLite (migrations, backups, restore), app tests, `/healthz`, `Dockerfile`, `compose.yaml`, `scripts/ship.ts`, `agents.md`. |
| `blog` | Bun + Hono Markdown renderer with posts, RSS, sitemap, SEO metadata, `llms.txt`, `scripts/ship.ts`, `agents.md`. Generates container files during `bun ship:setup`. |
| `static` | Plain files from `public/`, local preview server, `scripts/ship.ts`, `agents.md`. Generates container files during `bun ship:setup`. |

All three deploy to a Linux VPS or homelab through [shibumi-server](https://server.shibumistack.dev).

## Flags

| Flag | Description |
| --- | --- |
| `--template <id>` | Select template: `full-stack`, `blog`, or `static`. |
| `--yes`, `-y` | Non-interactive mode (requires project name and `--template`). |
| `--no-git` | Skip `git init`. |
| `--no-install` | Skip `bun install`. |
| `--spa` | Adopting only: serve `index.html` for unknown routes (default returns 404). |
| `--help`, `-h` | Show help. |
| `--version` | Show version. |

Creation is atomic: files are written to a temporary sibling directory and renamed into place. Failure or cancellation leaves nothing behind, and existing target directories are never touched. `git init` stages and commits nothing.

## Adopt an existing project

`bun create shibumi .` detects your build output directory (Astro and Vite `dist/`, Eleventy `_site/`, Next.js static export `out/`, plain files `public/`), copies `scripts/ship.ts`, adds the `ship*` scripts to `package.json`, installs `@clack/prompts`, and generates `Dockerfile`, `compose.yaml`, and `.dockerignore`. Git is untouched; pass `--no-install` to skip installation. Finish with `bun ship:setup`.

Adoption stops instead of guessing in two cases:

- **Existing `Dockerfile` or `compose.yaml`:** existing container files are never overwritten or reinterpreted.
- **`start` script in `package.json`:** indicates a server app; run `bun ship:setup` directly instead.

## Development

```sh
bun install
bun test        # Local CLI and regression tests (never deploys to a VPS)
bun check       # Native type checking (no standalone TypeScript dependency)
bun sync:ship   # Re-vendor scripts/ship.ts from its locked immutable snapshot
```

The vendored Ship client in `src/templates/ship.ts` is locked byte-for-byte via `scripts/ship.lock.json`; tests fail on any drift.

## Live deployment tests

The opt-in E2E suite packs and installs the CLI outside this checkout, runs Ship against a disposable VPS registration, checks live HTTPS pages in a browser, redeploys, verifies unhealthy-image recovery, and rolls back.

```sh
SHIBUMI_E2E=1 bun run test:e2e:matrix /absolute/path/to/target.json
```

The matrix covers every template in `src/args.ts` twice (full-stack with auth/uploads/SQLite persistence, blog with posts/drafts/feeds/Markdown alternates, static with nested pages/MIME types/404s) and restores the original fixture afterward. Read [scripts/e2e.md](scripts/e2e.md) before running it. Normal `bun test` does not run live checks.

Docs: <https://shibumistack.dev/docs>
