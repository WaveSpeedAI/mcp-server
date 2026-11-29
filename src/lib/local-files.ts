// Turn `@`-prefixed local file paths in a model's input into hosted URLs.
//
// The syntax is explicit on purpose — `-i image=@./cat.png`, borrowed from
// curl. An earlier draft also auto-detected bare paths (media extension +
// exists on disk), but that meant the CLI could upload a file the user never
// asked to share based on a heuristic; a value that merely looks like a
// filename must never leave the machine. No `@`, no upload: bare paths pass
// through to the API untouched and fail model validation there if they were
// meant to be files. The `@` is only read in fields the model's schema
// declares as files (isMediaField): prompts legitimately start with "@Image 1".

import fs from 'node:fs';
import path from 'node:path';

export interface LocalFileRef {
  /** Path as written by the user, `@` already stripped. */
  path: string;
  /** Dotted location in the input object, e.g. `image_urls.0`. */
  at: string;
}

export interface DetectOptions {
  /** Injected for tests; defaults to a real regular-file check. */
  exists?: (p: string) => boolean;
  /**
   * The model's top-level input properties (request schema): their declarations decide which
   * fields are files, nested objects and lists included. Without them no field is known to be a
   * file, and an `@path` value naming a local file is refused rather than sent as text.
   */
  props?: Record<string, unknown>;
  /** Every string is media (the caller built `input` from media fields only). */
  allFields?: boolean;
}

// The rule api-server (pkg/openapi/field_class.go) and the dashboard use: a field
// takes files when its schema declares them, never because of its name, so a text
// field such as `prompt` that merely starts with "@" ("@Image 1 waves") is never
// read as a file path:
//   - an enum is never a file;
//   - x-ui-component uploader, uploaders, mask or markup is a file field, any
//     other component (or none) is not.
// admin-portal refuses a field named like an upload that does not declare this.
const FILE_COMPONENTS = ['uploader', 'uploaders', 'mask', 'markup'];

type PropSchema = {
  enum?: unknown[];
  ['x-ui-component']?: unknown;
  properties?: Record<string, unknown>;
  items?: unknown;
};

const asProp = (prop: unknown): PropSchema | undefined =>
  prop && typeof prop === 'object' ? (prop as PropSchema) : undefined;

export function isMediaField(prop?: unknown): boolean {
  const def = asProp(prop);
  if (!def || (Array.isArray(def.enum) && def.enum.length > 0)) return false;
  const component = def['x-ui-component'];
  return typeof component === 'string' && FILE_COMPONENTS.includes(component.toLowerCase());
}

function isRegularFile(p: string): boolean {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/**
 * Walk the input and list every `@path` value. Pure over `exists`, so the
 * rules can be tested without touching the disk.
 */
export function collectLocalFiles(input: unknown, opts: DetectOptions = {}): LocalFileRef[] {
  const found: LocalFileRef[] = [];
  let unknownSchema = false;

  // `prop` is the schema of `node` (an array's elements take its items schema);
  // `media` is whether the nearest named field declares files.
  const walk = (node: unknown, at: string, prop: PropSchema | undefined, media: boolean): void => {
    if (Array.isArray(node)) {
      const items = asProp(prop?.items);
      node.forEach((v, i) => walk(v, at ? `${at}.${i}` : String(i), items, media));
      return;
    }
    if (node && typeof node === 'object') {
      const props = at === '' ? opts.props : prop?.properties;
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        const child = asProp(props?.[k]);
        walk(v, at ? `${at}.${k}` : k, child, opts.allFields || isMediaField(child));
      }
      return;
    }
    if (typeof node !== 'string' || !node.startsWith('@')) return;
    if (media) found.push({ path: node.slice(1), at });
    // Without the schema an "@Image 1" prompt reference is still text; only a value naming a real
    // local file is refused instead of being sent as a path.
    else if (!opts.props && (opts.exists ?? isRegularFile)(node.slice(1))) unknownSchema = true;
  };

  walk(input, '', undefined, !!opts.allFields);
  if (unknownSchema) {
    throw new Error(
      "Could not load the model's input schema, so the inputs that take files are unknown and an @path value cannot be uploaded. Try again.",
    );
  }
  return found;
}

function setAt(root: any, dotted: string, value: unknown): void {
  const parts = dotted.split('.');
  let cur = root;
  for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
  cur[parts[parts.length - 1]] = value;
}

export interface ResolveOptions extends DetectOptions {
  /** Uploads one file and resolves to its hosted URL. */
  upload: (filePath: string) => Promise<string>;
  /** Called once per distinct file before its upload starts. */
  onUpload?: (filePath: string, index: number, total: number) => void;
}

/**
 * Replace `@path` values in `input` with uploaded URLs. Returns a new object;
 * the caller's input is not mutated. A missing file is an error — the user
 * explicitly asked for an upload, so a silent pass-through would submit the
 * literal `@path` string to the model. Distinct paths upload once even when
 * referenced several times.
 */
export async function resolveLocalFiles(
  input: Record<string, unknown>,
  opts: ResolveOptions,
): Promise<{ input: Record<string, unknown>; uploaded: number }> {
  const refs = collectLocalFiles(input, opts);
  if (refs.length === 0) return { input, uploaded: 0 };

  const exists = opts.exists ?? isRegularFile;
  const missing = refs.filter((r) => !exists(r.path));
  if (missing.length > 0) {
    throw new Error(`File not found: ${missing.map((m) => m.path).join(', ')}`);
  }

  const distinct = [...new Set(refs.map((r) => path.resolve(r.path)))];
  const urls = new Map<string, string>();
  for (const [i, abs] of distinct.entries()) {
    opts.onUpload?.(abs, i, distinct.length);
    urls.set(abs, await opts.upload(abs));
  }

  const out = JSON.parse(JSON.stringify(input)) as Record<string, unknown>;
  for (const ref of refs) {
    setAt(out, ref.at, urls.get(path.resolve(ref.path))!);
  }
  return { input: out, uploaded: distinct.length };
}
