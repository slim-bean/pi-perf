import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../", import.meta.url));
const compiler = join(dirname(require.resolve("typescript/package.json")), "lib/tsc.js");

test("local compiler checks upload outcomes through external paths with spaces", () => {
  const directory = mkdtempSync(join(tmpdir(), "perf compiler contract "));
  try {
    const fixture = join(directory, "upload outcome.mts");
    const config = join(directory, "tsconfig.json");
    writeFileSync(config, JSON.stringify({
      extends: resolve(root, "tsconfig.json"),
      compilerOptions: { typeRoots: [resolve(root, "node_modules/@types")] },
      files: [fixture],
      include: [],
    }));
    const compile = () => spawnSync(process.execPath, [compiler, "--project", config, "--pretty", "false"], {
      cwd: root,
      encoding: "utf8",
      timeout: 30_000,
      env: process.env,
    });
    const source = (outcome: string) => `import type { UploadResult } from ${JSON.stringify(resolve(root, "src/upload-diagnostics.ts"))};
const result: UploadResult = { timestamp: "2026-01-01T00:00:00Z", target: "http://127.0.0.1/ingest", result: ${JSON.stringify(outcome)}, duration_ms: 1, bytes: 0 };
void result;\n`;
    writeFileSync(fixture, source("network_error"));
    const valid = compile();
    assert.ifError(valid.error);
    assert.equal(valid.status, 0, valid.stdout + valid.stderr);
    writeFileSync(fixture, source("unclassified_raw_error"));
    const invalid = compile();
    assert.ifError(invalid.error);
    assert.equal(invalid.status, 2, invalid.stdout + invalid.stderr);
    assert.match(invalid.stdout + invalid.stderr, /TS2322/);
    assert.match(invalid.stdout + invalid.stderr, /unclassified_raw_error/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
