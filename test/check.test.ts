// What the checker tells about a plan.

import { strict as assert } from "node:assert";
import { test } from "node:test";

import { check, describeProblem, isDeadline, wordsText } from "../src/index.js";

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
      $schema: "vpf/1.1",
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
  const report = check(JSON.stringify({ $schema: "vpf/1.1", wish: " ", steps: [{ id: "a", do: "A.", by: "person" }] }));
  const problem = report.problems[0];
  assert.ok(problem);
  assert.equal(describeProblem(problem), "plan.wish: the whole plan: The plan does not say what the person wishes.");
});

test("deadlines are dates with offsets or durations above zero", () => {
  const good = [
    "P7D",
    "P2W",
    "PT45M",
    "P1DT12H",
    "PT0H30M",
    "2027-01-15T18:00-03:00",
    "2027-01-15T18:00:00Z",
    "2028-02-29T09:30:15.250+05:30",
  ];
  const bad = [
    "",
    "P",
    "PT",
    "P1DT",
    "P0D",
    "PT0S",
    "P1M",
    "P1Y",
    "P1W2D",
    "P1.5D",
    "7 days",
    "2027-01-15",
    "2027-01-15T18:00",
    "2027-02-29T09:00Z",
    "2027-13-01T09:00Z",
    "2027-01-15T24:00Z",
    "2027-01-15t18:00z",
    "2027-01-15T18:00:00.Z",
  ];
  for (const text of good) assert.ok(isDeadline(text), text);
  for (const text of bad) assert.ok(!isDeadline(text), text);
});

test("a start keeps the dates from and until which runs start", () => {
  const report = check(
    JSON.stringify({
      $schema: "vpf/1.1",
      wish: "The monthly sales report",
      start: { on: "schedule", dates: [1], time: "08:00", from: "2027-01-15T00:00-03:00", until: "2027-06-30T23:59-03:00" },
      steps: [{ id: "numbers", do: "Export the sales.", by: "algorithm", run: "export-sales" }],
    }),
  );
  assert.equal(report.mayRun, true);
  assert.equal(report.plan?.start?.from, "2027-01-15T00:00-03:00");
  assert.equal(report.plan?.start?.until, "2027-06-30T23:59-03:00");
});

test("a plan's step asks with named texts, and a step does its items one after the other", () => {
  const report = check(
    JSON.stringify({
      $schema: "vpf/1.1",
      wish: "Every round built",
      steps: [
        { id: "pieces", do: "List the pieces, one per line.", by: "algorithm", run: "cat pieces.txt" },
        {
          id: "rounds",
          do: "Build the round {{item}}.",
          by: "plan",
          plan: "round",
          for_each: "pieces",
          one_by_one: true,
          asked: { piece: "{{item}}", branch: "v3", attempts: 2, files: ["notes/{{item}}.md"] },
        },
      ],
    }),
  );
  assert.deepEqual(report.problems, []);
  const step = report.plan?.steps[1];
  assert.equal(step?.one_by_one, true);
  assert.deepEqual(step?.asked, { piece: "{{item}}", branch: "v3", attempts: 2, files: ["notes/{{item}}.md"] });
  const said = wordsText(report.plan!);
  assert.ok(said.includes('asked “attempts: 2, branch: v3, files: ["notes/{{item}}.md"], piece: {{item}}”'), said);
  assert.match(said, /one after the other/);
});
