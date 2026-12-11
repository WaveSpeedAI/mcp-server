import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The MCP registry entry is published from server.json after npm publishes
// package.json's version; a release that bumps only package.json resubmits
// the previous registry version and the registry refuses it (1.3.8).
const read = (file: string) => JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'));

describe('release metadata', () => {
  it('server.json names the same version as package.json, for the entry and its npm package', () => {
    const pkg = read('package.json');
    const server = read('server.json');
    const npm = server.packages.find((p: { registryType: string }) => p.registryType === 'npm');
    expect(server.version).toBe(pkg.version);
    expect(npm.identifier).toBe(pkg.name);
    expect(npm.version).toBe(pkg.version);
  });
});
