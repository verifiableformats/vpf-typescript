// What the checker tells about a plan.

import { strict as assert } from "node:assert";
import { test } from "node:test";

import { check, describeProblem } from "../src/index.js";

test("a file that is not JSON is not a plan", () => {
  const report = check("{ nope");
  assert.equal(report.mayRun, false);
  assert.equal(report.plan, undefined);
  assert.equal(report.problems[0]?.reason, "file.invalid");
  assert.equal(report.problems[0]?.step, null);
  assert.match(report.problems[0]?.detail ?? "", /not JSON/);
});

test("a problem names its step, its sentence and its detail", () => {
  const report = check(
    JSON.stringify({
      $schema: "vpf/1",
      wish: "A report",
      steps: [{ id: "write", do: "Write about {{later}}.", by: "agent", proof: { by: "person" } }],
    }),
  );
  assert.equal(report.mayRun, false);
  assert.ok(report.plan, "a plan that has problems is still read");
  const problem = report.problems[0];
  assert.ok(problem);
  assert.equal(problem.reason, "reference.unknown");
  assert.equal(problem.step, "write");
  assert.equal(problem.message, "A text names something that is neither asked nor a step.");
  assert.equal(
    describeProblem(problem),
    "reference.unknown: write: A text names something that is neither asked nor a step. ({{later}})",
  );
});

test("a plan's problems about the whole plan say so", () => {
  const report = check(JSON.stringify({ $schema: "vpf/1", wish: " ", steps: [{ id: "a", do: "A.", by: "person" }] }));
  const problem = report.problems[0];
  assert.ok(problem);
  assert.equal(describeProblem(problem), "plan.wish: the whole plan: The plan does not say what the person wishes.");
});
