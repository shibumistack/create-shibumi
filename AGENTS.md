# Agent Notes

This is the public source for the `create-shibumi` npm package, the Shibumi Stack scaffolder. The release plan and contracts live in the shibumistack.dev repo at `.plans/cli-vps-release.md`; site copy at shibumistack.dev is the product contract and is never walked back.

## Commands

```sh
bun install
bun test        # CLI tests only (bunfig scopes test root to ./test)
bun check       # native checker (Bun >=1.4.4); check script uses --no-script
bun sync:ship   # re-vendor Ship client from the locked immutable snapshot
```

## Layout

- `src/cli.ts`: entry, prompts, exit codes. `src/args.ts`: strict parser. `src/create.ts`: atomic scaffold. `src/adopt.ts`: `bun create shibumi .` on an existing project (vendor the client, add scripts, generate the static image files).
- `src/templates/<id>/`: template assets copied verbatim into generated projects (template `test/` folders ship to projects; they are not this package's tests).
- `src/templates/ship.ts`: vendored Ship client, byte-locked to `scripts/ship.lock.json`. Never edit by hand; update the lock and run `bun sync:ship`.
- `src/extensions/`: bundled auth, email, uploads and admin source; `bun run sync:extensions` regenerates the locked installer.
- `scripts/e2e.ts` and `scripts/e2e-matrix.ts`: opt-in local/live acceptance. The matrix requires `SHIBUMI_E2E=1`, an ownership-checked disposable full-stack fixture, and an external target file; see `scripts/e2e.md`. It scaffolds every current template twice and restores the original fixture. Never point it at production.
- Template `.gitignore` files are stored as `gitignore` (npm pack strips dotted ones); `create.ts` renames them at scaffold time.

## Upstream releases (shibumistack.dev)

shibumistack.dev is the org's publishing point. When it publishes a new artifact, this repo owes a follow-up; the full flow is in `PUBLISHING.md` → "Ship client releases".

| Published on shibumistack.dev | Follow-up here / in other repos |
|---|---|
| Ship client (`/ship/latest.ts` → new `vN.ts`) | Bump this repo's `scripts/ship.lock.json` to the new URL + sha256, run `bun run sync:ship`, review, commit. Same lock+sync step is then owed in shibumi-forms and shibumi-server, and shibumistack.dev's own `scripts/ship.ts` must match. |
| `public/shibumi.css` (design tokens) | Forms and server re-run their css sync; never hand-edit vendored copies. |
| create-shibumi CLI release (this repo) | bump `createShibumiVersion` in shibumistack.dev's `package.json` (generator meta on all pages reads it). |
| shibumi-server release | bump `shibumiServerVersion` in shibumistack.dev's `package.json`. |

This package's own release steps keep their home in `PUBLISHING.md`; that file now also records the cross-repo Ship client release flow.

## Hard rules

- The package is public. Keep its explicit pack allowlist and CI guards; npm publishing is manual and owner-only.
- No shell-string exec anywhere; `Bun.spawn` argument arrays only. CI greps for violations.
- Atomic creation invariants: exclusive mkdtemp temp sibling, mkdir-reserved rename, destination absent on any failure/cancel/signal, existing paths never touched, git never stages or commits.
- Exit codes: 0 success, 1 runtime failure, 2 usage error, 130 SIGINT, 143 SIGTERM.
- Security gates from the release plan are hard blocks: no unauthenticated mutation endpoints in templates, adversarial review before any publish, HIGH findings block.

## Gotchas

- Runtime floor is Bun 1.4.4: keep `MINIMUM_BUN`, package/template engines, the CI minimum-version job and onboarding requirements aligned. The CLI checks before all paths, including `--print-installer`. Package check scripts must use `bun check --no-script` to avoid recursive script dispatch. No direct `typescript` dependency is needed; keep `@types/bun`.

- `bun run verify:packed` uses `bun pm pack` and runs without a source checkout dependency. Live tests are separate from normal `bun test`; `SHIBUMI_E2E=1 bun run test:e2e:matrix /absolute/target.json` actually replaces, commits, pushes and deploys the dedicated fixture.
- Live fixture safety must validate every effective fetch and push URL (`git remote get-url --all origin` and `--push --all origin`), including Git rewrites, before setup, deployment, rollback and direct pushes. Checking only the fetch URL misses `pushurl` and `pushInsteadOf`.
- SIGKILL delivery is asynchronous. Linux termination assertions must wait boundedly for a missing or zombie process; `/proc` can report either `ENOENT` or `ESRCH` during exit. Do not swallow other read errors or accept a still-running process.
- E2E cancellation stops local process groups before fixture restoration. Forced termination retains `matrix.lock` for manual recovery. Restore may have no source diff if the first replacement failed before committing; skip that empty commit and still deploy/check persistence. Linux-only subprocess tests skip on other platforms.
- Agent/non-interactive Ship setup can exit 0 after generating static container files without deploying. Review, commit and push the generated files, rerun setup, and verify the exact commit in server status. Register the generated Compose service (`app`), not the server CLI default (`web`).
- Static HTML can be fresh in the browser's navigation cache after a deploy or rollback. Live checks use a normal reload, not a cache wipe, and independently check that version B's ETag revalidates to version A's changed HTML after rollback.
- Blog canonicals have trailing slashes; Markdown alternates use `/posts/<slug>.md`. Set `src/site.ts` to the live origin before publishing, and use `draft: true` to exclude private posts.

- Never `import` `src/templates/ship.ts` from anything in `include` (tsconfig): the client is authored without `noUncheckedIndexedAccess` and adds ten errors to `bun check` the moment it joins this program. `src/adopt.ts` reuses its static-image generators through a computed dynamic import (specifier in a variable, so the checker leaves it as `any`), always after verifying the checksum lock; tests drive the client through its entry point or a child process instead.
- The Ship client renders its setup plan only when stdin and stdout are both terminals, so the plan path cannot be tested through pipes. `test/fixtures/pty-run.py` owns a pty and feeds keystrokes in once the child goes quiet (`script` cannot do it: it needs its own stdin to be a terminal). Two gotchas it exists to encode: a pty forked with no window size reports zero columns and clack then wraps every single character onto its own line, and the agent-detection env vars of whatever shell runs the tests must be scrubbed (`humanEnv`) or the client takes its non-interactive path. `test/fixtures/fake-tools.ts` stands in for `gh` and `ssh`; its fake origin is a local bare repo wired in as the remote's *push* URL, because `git remote get-url` resolves `url.<base>.insteadOf` and the client refuses a non-GitHub origin.

- Tests are hermetic via `test/fixtures/hermetic-env.ts` (bunfig `preload`): temp `HOME`, empty `GIT_CONFIG_GLOBAL` + `GIT_CONFIG_NOSYSTEM`, fixed `GIT_AUTHOR_*`/`GIT_COMMITTER_*`, no SSH agent. A developer gitconfig with SSH commit signing otherwise fails every test commit. Bun 1.4.x `Bun.spawn` without `env` passes the *startup* environment and ignores later `process.env` writes, so the preload wraps `Bun.spawn`/`spawnSync` to default `env` to `process.env`.

- `bun build` inlines `process.env.NODE_ENV` at build time (defaults to "development"), so the runtime container `ENV NODE_ENV=production` is ignored in bundled code. Read `process.env["NODE_ENV"]` (bracket form) to force a runtime lookup. Caught only by running the built container, never by unit tests (they run from source). Extensions gate security behavior on this (auth login-link fail-closed).
- `bun-types` already declares `*.yaml` and `*.yml` (`export = any`). Do NOT add a `declare module "*.yaml"` shim — it collides (TS2309 "export assignment ... other exported elements"). Just `import cfg from "./x.yaml"`; Bun bundles the parsed value into the image at build.
- Hono: never hand-compose middleware (e.g. csrf() wrapping requireAuth in one `.use`); the returned Response is dropped and you get a 500 "Context is not finalized". Use separate `.use()` calls. Each `.use()` adds an `ALL /prefix/*` entry to `app.routes`, so mirror the count in route-pin tests.
- Hono `onError` must re-apply the security-header set AND return `err.getResponse()` for `HTTPException`, else framework 4xx (CSRF 403) collapse to 500. Non-HTTPException stays a logged 500.
- Extension config: non-secret tunables live in `src/config/<ext>.yaml` (bundled, validated at boot, fail loud on bad value). Secrets/per-deploy config go server-side via `bun ship:env` (never committed YAML). Config file must be imported (not runtime-read): the Dockerfile only copies `dist/`, so import-bundling is the only path into the image.
- Extensions are copied-in owned code. `bun run shibumi update` re-vendors the installer (via `bunx create-shibumi@latest --print-installer`, checksum-verified) and reports drift; it never overwrites installed files. Per-extension versions recorded in `.shibumi/installed.json` at install.
- Hono `csrf()` default derives the expected origin from the request URL. Behind a TLS-terminating proxy (Caddy) the app sees http://, browsers send the https Origin, so every form-content-type POST 403s in production only. Use `csrf(csrfOptions())` (auth lib) which pins to APP_ORIGIN. Same-scheme tests and local dev can never catch this class; only a real TLS deploy does (found in the first kunstfy.com dogfood).
- Every script a template vendors must declare its deps in that template's package.json. Static template shipped no deps while scripts/ship.ts imports @clack/prompts; bun auto-install masked it until an empty node_modules disabled auto-install and every interactive ship command died. verify:packed doesn't catch it (acceptance never runs ship.ts interactively).
- `git tag vX.Y.Z` fails "fatal: no tag message?": repo config forces annotated tags. Use `git tag -m "create-shibumi X.Y.Z" vX.Y.Z`.
- Generator attribution: the blog template's `<meta name="generator" content="Shibumistack.dev v{{generator-version}}">` token is substituted by `create.ts` from this package's `package.json` version at scaffold time, so generated projects always record the exact CLI release — nothing to update per release here. The separate shibumistack.dev repo can't read this package.json, so it tracks the same value in its own `package.json` under `createShibumiVersion`; bump that field in the site repo on every release, or the site's generator tag drifts.
- Blog dev (`bun --hot serve.ts`) and static preview (`bun scripts/preview.ts`) both bind 9001; a second instance fails loudly instead of silently binding the next port. Kill by port if needed (`lsof -ti :9001`). The blog renders live from source; nothing needs a build before dev.
