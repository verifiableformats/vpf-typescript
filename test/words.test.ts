// A plan in words, the same in every SDK.

import { strict as assert } from "node:assert";
import { test } from "node:test";

import { check, words, wordsText } from "../src/index.js";

const text = `{
  "$schema": "vpf/1",
  "wish": "The report, sent",
  "steps": [
    { "id": "numbers", "do": "Export the sales.", "by": "algorithm", "run": "export", "on_fail": "agent" },
    { "id": "report", "do": "Write the report.", "by": "agent",
      "proof": [{ "by": "algorithm", "needs": [{ "need": "files", "path": "report.md" }] },
                { "by": "person", "ask": "Send it?" }] },
    { "id": "send", "do": "Send it.", "by": "person" }
  ]
}`;

test("a plan reads in words", () => {
  const plan = check(text).plan;
  assert.ok(plan);
  assert.equal(
    wordsText(plan),
    `The wish: The report, sent

Step 1 · numbers
  What to do:     Export the sales.
  Who does it:    An algorithm runs \`export\`
  What proves it: The command ends without an error.
                  If the command fails, an agent fixes what stands in the way, and the command runs again as the proof.

Step 2 · report
  What to do:     Write the report.
  Who does it:    An agent
  What proves it: These must be there: \`report.md\`
                  The person answers yes to: “Send it?”

Step 3 · send
  What to do:     Send it.
  Who does it:    A person
  What proves it: Their word stands.
`,
  );
});

test("each step's words are given as data", () => {
  const plan = check(text).plan;
  assert.ok(plan);
  const [first, second] = words(plan);
  assert.equal(first?.number, 1);
  assert.equal(first?.who, "An algorithm runs `export`");
  assert.deepEqual(second?.proofs[1], { says: "The person answers yes to:", quote: "Send it?" });
});
