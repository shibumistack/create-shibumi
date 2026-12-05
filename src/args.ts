import { basename, dirname } from "path";

export const TEMPLATES = ["static", "full-stack", "blog"] as const;
export type TemplateId = (typeof TEMPLATES)[number];

export interface ParsedArgs {
  help: boolean;
  version: boolean;
  yes: boolean;
  git: boolean;
  install: boolean;
  // `bun create shibumi .` adopts the current project instead of scaffolding.
  adopt: boolean;
  spa: boolean;
  name?: string;
  parentDir?: string;
  template?: TemplateId;
}

export type ParseResult =
  | { ok: true; args: ParsedArgs }
  | { ok: false; error: string };

// Verified baseline for native bun check and the shipped version-2 lockfiles.
// Keep package/template engines and onboarding requirements aligned.
export const MINIMUM_BUN = "1.4.4";

export function bunVersionProblem(version: string, minimum = MINIMUM_BUN): string | null {
  const parse = (value: string) => value.split("-")[0]!.split(".").map((part) => Number(part) || 0);
  const [major = 0, minor = 0, patch = 0] = parse(version);
  const [minMajor = 0, minMinor = 0, minPatch = 0] = parse(minimum);
  const current = major * 1_000_000 + minor * 1_000 + patch;
  const floor = minMajor * 1_000_000 + minMinor * 1_000 + minPatch;
  if (current >= floor) return null;
  return `create-shibumi needs Bun ${minimum} or newer; you are running ${version}. Update with: bun upgrade`;
}

// Lowercase npm-style project names only; also the directory name.
export const NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;

const VALUE_FLAGS = new Set(["--template"]);
const BOOLEAN_FLAGS = new Set([
  "--help",
  "-h",
  "--version",
  "--yes",
  "-y",
  "--no-git",
  "--no-install",
  "--spa",
]);

export function validateName(name: string): string | null {
  if (!NAME_PATTERN.test(name)) {
    return `Invalid project name "${name}". Use lowercase letters, digits, ".", "_" or "-", starting with a letter or digit.`;
  }
  if (name.length > 128) {
    return `Project name too long (max 128 characters).`;
  }
  return null;
}

export function parseArgs(argv: string[]): ParseResult {
  const args: ParsedArgs = {
    help: false,
    version: false,
    yes: false,
    git: true,
    install: true,
    adopt: false,
    spa: false,
  };
  const positionals: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i]!;

    if (!raw.startsWith("-")) {
      positionals.push(raw);
      continue;
    }

    let flag = raw;
    let inlineValue: string | undefined;
    const eq = raw.indexOf("=");
    if (raw.startsWith("--") && eq !== -1) {
      flag = raw.slice(0, eq);
      inlineValue = raw.slice(eq + 1);
    }

    if (VALUE_FLAGS.has(flag)) {
      let value = inlineValue;
      if (value === undefined) {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("-")) {
          return { ok: false, error: `${flag} requires a value.` };
        }
        value = next;
        i++;
      }
      if (flag === "--template") {
        if (!(TEMPLATES as readonly string[]).includes(value)) {
          return {
            ok: false,
            error: `Unknown template "${value}". Available: ${TEMPLATES.join(", ")}.`,
          };
        }
        args.template = value as TemplateId;
      }
      continue;
    }

    if (BOOLEAN_FLAGS.has(flag)) {
      if (inlineValue !== undefined) {
        return { ok: false, error: `${flag} does not take a value.` };
      }
      if (flag === "--help" || flag === "-h") args.help = true;
      else if (flag === "--version") args.version = true;
      else if (flag === "--yes" || flag === "-y") args.yes = true;
      else if (flag === "--no-git") args.git = false;
      else if (flag === "--no-install") args.install = false;
      else if (flag === "--spa") args.spa = true;
      continue;
    }

    return { ok: false, error: `Unknown flag: ${flag}` };
  }

  if (args.help || args.version) {
    return { ok: true, args };
  }

  if (positionals.length > 1) {
    return {
      ok: false,
      error: `Unexpected argument "${positionals[1]}". Pass one project name.`,
    };
  }
  if (positionals.length === 1) {
    const rawTarget = positionals[0]!;
    if (rawTarget === ".") {
      args.adopt = true;
    } else {
      const trimmed = rawTarget.replace(/\/+$/, "");
      if (trimmed.includes("/")) {
        const name = basename(trimmed);
        const err = validateName(name);
        if (err) return { ok: false, error: err };
        args.name = name;
        args.parentDir = dirname(trimmed);
      } else {
        const err = validateName(rawTarget);
        if (err) return { ok: false, error: err };
        args.name = rawTarget;
      }
    }
  }

  if (args.spa && !args.adopt) {
    return {
      ok: false,
      error: `--spa applies to adopting an existing project: bun create shibumi .`,
    };
  }
  if (args.adopt && args.template) {
    return {
      ok: false,
      error: `--template does not apply to an existing project; bun create shibumi . adds deploy tooling to what is already here.`,
    };
  }

  if (args.yes && !args.adopt) {
    if (!args.name) {
      return { ok: false, error: `--yes requires a project name.` };
    }
    if (!args.template) {
      return { ok: false, error: `--yes requires --template (${TEMPLATES.join(", ")}).` };
    }
  }

  return { ok: true, args };
}

export const HELP_TEXT = `create-shibumi: scaffold a Shibumi Stack project

Usage
  bun create shibumi@latest [name] [flags]
  bun create shibumi@latest .           add deploy tooling to this project
  bunx create-shibumi [name] [flags]

Flags
  --template <id>       full-stack, blog, or static
  --yes, -y             non-interactive; requires name and --template
  --no-git              skip git init
  --no-install          skip dependency install
  --spa                 adopting only: unknown paths serve index.html
  --help, -h            show this help
  --version             show version

Docs: https://shibumistack.dev/docs
`;
