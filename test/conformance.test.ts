// Every conformance case of the specification, and every example.

import { strict as assert } from "node:assert";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { check, REASONS } from "../src/index.js";

const root = join(import.meta.dirname, "..", "..");
const read = (...path: string[]): string => readFileSync(join(root, ...path), "utf8");

interface Case {
  plan: string;
  valid: boolean;
  reasons?: string[];
}
const { cases } = JSON.parse(read("conformance", "cases.json")) as { cases: Case[] };

test("every case is checked as the specification says", () => {
  const failures: string[] = [];
  for (const item of cases) {
    const found = [...new Set(check(read("conformance", "plans", item.plan)).problems.map((p) => p.reason))].sort();
    const expected = item.valid ? [] : [...new Set(item.reasons ?? [])].sort();
    if (found.join() !== expected.join()) failures.push(`${item.plan}: expected ${expected.join(", ")}, found ${found.join(", ")}`);
  }
  assert.deepEqual(failures, []);
});

test("every example may run", () => {
  for (const name of readdirSync(join(root, "examples"))) {
    const report = check(read("examples", name));
    assert.deepEqual(report.problems, [], name);
    assert.ok(report.plan, name);
    assert.ok(report.mayRun, name);
  }
});

test("the reasons are those of the specification", () => {
  const expected = new Set(cases.flatMap((item) => item.reasons ?? []));
  assert.deepEqual(Object.keys(REASONS).sort(), [...expected].sort());
});
