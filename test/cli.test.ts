// The \`vpf\` command, run as a person runs it.

import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..", "..");
const cli = join(root, "build", "src", "cli.js");
const vpf = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: "utf8" });

test("check passes a plan that may run", () => {
  const run = vpf("check", "examples/monthly-sales-report.vpf.json");
  assert.equal(run.status, 0);
  assert.equal(run.stdout, "examples/monthly-sales-report.vpf.json: no problems, it may run\n");
});

test("check tells every problem and fails", () => {
  const run = vpf("check", "conformance/plans/several-problems.vpf.json");
  assert.equal(run.status, 1);
  assert.ok(run.stdout.startsWith("conformance/plans/several-problems.vpf.json: 5 problems\n"), run.stdout);
  const sentence = "An id is not 1 to 24 small letters, digits or -, or is asked or item.";
  assert.ok(run.stdout.includes(`  step.id: Count: ${sentence}\n`), run.stdout);
});

test("check answers in JSON", () => {
  const run = vpf("check", "--json", "examples/blog-post.vpf.json", "conformance/plans/plan-wish-blank.vpf.json");
  assert.equal(run.status, 1);
  const answers = JSON.parse(run.stdout) as { file: string; may_run: boolean; problems: { reason: string; step: string | null }[] }[];
  assert.equal(answers.length, 2);
  assert.equal(answers[0]?.may_run, true);
  assert.equal(answers[1]?.problems[0]?.reason, "plan.wish");
  assert.equal(answers[1]?.problems[0]?.step, null);
});

test("show says a plan in words", () => {
  const run = vpf("show", "examples/blog-post.vpf.json");
  assert.equal(run.status, 0);
  assert.ok(run.stdout.startsWith("The wish: "), run.stdout);
  assert.ok(run.stdout.includes("Step 1 · "), run.stdout);
});

test("a file that cannot be read ends with 2", () => {
  const run = vpf("check", "none.vpf.json");
  assert.equal(run.status, 2);
  assert.match(run.stderr, /vpf: cannot read none\.vpf\.json/);
});

test("without a command the usage is told", () => {
  const run = vpf();
  assert.equal(run.status, 2);
  assert.match(run.stderr, /Usage: vpf check/);
});

test("--version says the version of the package", () => {
  const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
  const run = vpf("--version");
  assert.equal(run.status, 0);
  assert.equal(run.stdout, `vpf ${version}\n`);
});

test("check says its version when it does not know a field", () => {
  const run = vpf("check", "conformance/plans/file-unknown-step-field.vpf.json");
  assert.equal(run.status, 1);
  const version = (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string }).version;
  const hint = `  This is vpf ${version}, and VPF 1.1 is still a draft: a newer vpf may know a field this one does not.\n`;
  assert.ok(run.stdout.endsWith(hint), run.stdout);
  assert.ok(!vpf("check", "conformance/plans/several-problems.vpf.json").stdout.includes(hint));
});
