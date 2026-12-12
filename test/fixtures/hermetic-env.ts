// Preloaded by bunfig.toml before any test file. Tests spawn real `git`, the
// Ship client and fake `gh`/`ssh` with the inherited environment, so whatever
// the developer's machine has configured leaks in: a global gitconfig with
// `commit.gpgsign` + `gpg.format=ssh` makes every commit try to load a key
// from ~/.ssh, `url.<base>.insteadOf` rewrites the fake origin, a missing
// identity fails `git commit` in a fresh sandbox, and a live SSH agent or
// `GIT_SSH_COMMAND` reaches for real credentials. Pin all of it here so the
// suite behaves the same on every machine, CI runner and sandbox.
//
// Every helper that builds an explicit env spreads `process.env` first, and
// node:child_process inherits it. Bun.spawn/spawnSync do not: called without
// `env` they hand the child the environment the process *started* with, and
// later `process.env` writes never reach it (Bun 1.4.x). So both are wrapped
// below to default `env` to the live `process.env`.
import { afterAll } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "create-shibumi-test-home-"));
const home = join(root, "home");
const xdg = join(home, ".config");
mkdirSync(xdg, { recursive: true });
const gitconfig = join(home, ".gitconfig");
writeFileSync(
  gitconfig,
  [
    "[init]",
    "\tdefaultBranch = main",
    "[commit]",
    "\tgpgsign = false",
    "[tag]",
    "\tgpgsign = false",
    "[core]",
    "\thooksPath = /dev/null",
    "",
  ].join("\n")
);

const env = process.env;

// Anything that points git at another repository, config or credential path.
for (const key of Object.keys(env)) {
  if (/^GIT_/.test(key)) delete env[key];
}
// SSH agent and askpass helpers: tests must never reach real keys.
for (const key of ["SSH_AUTH_SOCK", "SSH_AGENT_PID", "SSH_ASKPASS", "SSH_ASKPASS_REQUIRE", "GPG_AGENT_INFO", "GNUPGHOME"]) {
  delete env[key];
}

Object.assign(env, {
  HOME: home,
  XDG_CONFIG_HOME: xdg,
  GIT_CONFIG_GLOBAL: gitconfig,
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
  GIT_TERMINAL_PROMPT: "0",
  // Belt and braces for anything that still shells out to the real ssh.
  GIT_SSH_COMMAND: "ssh -F /dev/null -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null",
  TZ: "UTC",
});

type SpawnArgs = [unknown, ...unknown[]];
function withEnv(args: SpawnArgs): SpawnArgs {
  const [first, second, ...rest] = args;
  if (Array.isArray(first)) {
    const options = (second ?? {}) as { env?: unknown };
    return [first, { ...options, env: options.env ?? process.env }, ...rest];
  }
  const options = first as { env?: unknown };
  return [{ ...options, env: options.env ?? process.env }, second, ...rest];
}
const spawn = Bun.spawn;
const spawnSync = Bun.spawnSync;
Bun.spawn = ((...args: SpawnArgs) => (spawn as (...a: unknown[]) => unknown)(...withEnv(args))) as typeof Bun.spawn;
Bun.spawnSync = ((...args: SpawnArgs) => (spawnSync as (...a: unknown[]) => unknown)(...withEnv(args))) as typeof Bun.spawnSync;

// `process.on("exit")` never fires under `bun test`; a top-level afterAll in a
// preload runs once after the whole run.
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});
