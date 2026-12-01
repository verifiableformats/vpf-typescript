// The checker of VPF 1.
//
// It follows the specification: first whether the file is a plan at all, then the problems of the plan, then what
// its texts name. Each problem has a reason that does not change, the step it is about (null for the whole plan)
// and, at times, a detail.

import { REASONS, type Reason } from "./reasons.js";
import { type Plan, type Proof, type Step, proofsOf } from "./types.js";

/** One reason a plan may not run. */
export interface Problem {
  /** The reason, as the specification names it, such as `step.id`. */
  reason: Reason;
  /** The id of the step it is about, or null for the whole plan. */
  step: string | null;
  /** The reason in words. */
  message: string;
  /** More about this case, such as the reference that names nothing. */
  detail?: string;
}

/** What the checker found. */
export interface Report {
  /** Every problem. */
  problems: Problem[];
  /** The plan, when the file has the shape of one, even with problems. */
  plan?: Plan;
  /** Whether the plan may run: it was read and has no problem. */
  mayRun: boolean;
}

/** A problem on one line: `reason: step: sentence (detail)`. */
export function describeProblem(problem: Problem): string {
  const detail = problem.detail === undefined ? "" : ` (${problem.detail})`;
  return `${problem.reason}: ${problem.step ?? "the whole plan"}: ${problem.message}${detail}`;
}

type Value = Record<string, unknown>;
type Test = (value: unknown) => boolean;

const BY = ["agent", "algorithm", "person", "plan"];
const PROVER = ["algorithm", "agent", "person"];
const TOOLS = ["read", "write", "commands", "internet", "screen"];
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const START: Record<string, string[]> = {
  asked: [],
  schedule: ["days", "time"],
  every: ["minutes"],
  files: ["paths"],
  request: [],
};
const NEED: Record<string, { required: string[]; optional: string[] }> = {
  files: { required: ["path"], optional: ["at_least"] },
  folder: { required: ["path"], optional: [] },
  names: { required: ["path", "files"], optional: [] },
  headings: { required: ["path", "headings"], optional: [] },
  repository: { required: ["path"], optional: ["branch"] },
};
const STEP_FIELDS = ["id", "do", "by", "proof", "run", "on_fail", "agent", "model", "tools", "plan"];
const PROOF_FIELDS = ["by", "run", "needs", "check", "agent", "model", "ask"];
const PROOF_KIND_FIELDS: Record<string, string[]> = {
  algorithm: ["run", "needs"],
  agent: ["check", "agent", "model"],
  person: ["ask"],
};

const has = (object: object, key: string): boolean => Object.prototype.hasOwnProperty.call(object, key);
const isObject = (value: unknown): value is Value =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isCount = (value: unknown): boolean => Number.isInteger(value) && (value as number) >= 0;
const isTexts = (value: unknown): boolean => Array.isArray(value) && value.every(isText);
const blank = (value: unknown): boolean => !isText(value) || value.trim() === "";
const oneOf =
  (allowed: string[]): Test =>
  (value) =>
    isText(value) && allowed.includes(value);

/** What makes a parsed file not a plan, as short details; empty when it is one. */
function shape(plan: unknown): string[] {
  const wrong: string[] = [];
  const only = (object: Value, allowed: string[], where: string): void => {
    for (const key of Object.keys(object)) if (!allowed.includes(key)) wrong.push(`${where}${key} is not a field of VPF 1`);
  };
  const need = (object: Value, key: string, test: Test, where: string): void => {
    if (!has(object, key)) wrong.push(`${where}${key} is missing`);
    else if (!test(object[key])) wrong.push(`${where}${key} has the wrong type`);
  };
  const may = (object: Value, key: string, test: Test, where: string): void => {
    if (has(object, key) && !test(object[key])) wrong.push(`${where}${key} has the wrong type`);
  };

  if (!isObject(plan)) return ["the file is not one object"];
  if (plan["$schema"] !== "vpf/1") {
    return [has(plan, "$schema") ? `$schema is ${JSON.stringify(plan["$schema"])}, not "vpf/1"` : "$schema is missing"];
  }
  only(plan, ["$schema", "wish", "start", "limits", "steps"], "");
  need(plan, "wish", isText, "");
  need(plan, "steps", Array.isArray, "");

  if (has(plan, "start")) {
    const start = plan["start"];
    const fields = isObject(start) && isText(start["on"]) && has(START, start["on"]) ? START[start["on"]] : undefined;
    if (!isObject(start) || fields === undefined) wrong.push("start.on is not a kind of start");
    else {
      only(start, ["on", ...fields], "start.");
      const tests: Record<string, Test> = {
        days: (v) => Array.isArray(v) && v.every(oneOf(DAYS)),
        time: isText,
        minutes: isCount,
        paths: isTexts,
      };
      for (const key of fields) need(start, key, tests[key] ?? isText, "start.");
    }
  }
  if (has(plan, "limits")) {
    const limits = plan["limits"];
    if (!isObject(limits)) wrong.push("limits has the wrong type");
    else {
      only(limits, ["repeats", "minutes", "cost", "month"], "limits.");
      may(limits, "repeats", isCount, "limits.");
      may(limits, "minutes", isCount, "limits.");
      may(limits, "cost", Number.isFinite, "limits.");
      may(limits, "month", Number.isFinite, "limits.");
    }
  }

  const steps = Array.isArray(plan["steps"]) ? (plan["steps"] as unknown[]) : [];
  steps.forEach((step, n) => {
    const where = `step ${n + 1}: `;
    if (!isObject(step)) {
      wrong.push(`${where}is not an object`);
      return;
    }
    only(step, STEP_FIELDS, where);
    need(step, "id", isText, where);
    need(step, "do", isText, where);
    need(step, "by", oneOf(BY), where);
    for (const key of ["run", "agent", "model", "plan"]) may(step, key, isText, where);
    may(step, "on_fail", (v) => v === "agent", where);
    may(step, "tools", (v) => Array.isArray(v) && v.every(oneOf(TOOLS)), where);
    may(step, "proof", (v) => isObject(v) || (Array.isArray(v) && v.every(isObject)), where);
    const proof = step["proof"];
    if (has(step, "proof") && !(isObject(proof) || Array.isArray(proof))) return;
    const proofs: unknown[] = proof === undefined ? [] : Array.isArray(proof) ? proof : [proof];
    for (const item of proofs) {
      if (!isObject(item)) continue;
      only(item, PROOF_FIELDS, `${where}proof.`);
      need(item, "by", oneOf(PROVER), `${where}proof.`);
      for (const key of ["run", "check", "agent", "model", "ask"]) may(item, key, isText, `${where}proof.`);
      if (!has(item, "needs")) continue;
      const needs = item["needs"];
      if (!Array.isArray(needs)) {
        wrong.push(`${where}proof.needs has the wrong type`);
        continue;
      }
      for (const entry of needs as unknown[]) {
        const kind = isObject(entry) && isText(entry["need"]) && has(NEED, entry["need"]) ? NEED[entry["need"]] : undefined;
        if (!isObject(entry) || kind === undefined) {
          wrong.push(`${where}a need is not a kind of need`);
          continue;
        }
        only(entry, ["need", ...kind.required, ...kind.optional], `${where}need.`);
        const tests: Record<string, Test> = {
          path: isText,
          files: isText,
          headings: isTexts,
          at_least: isCount,
          branch: isText,
        };
        for (const key of kind.required) need(entry, key, tests[key] ?? isText, `${where}need.`);
        for (const key of kind.optional) may(entry, key, tests[key] ?? isText, `${where}need.`);
      }
    }
  });
  return wrong;
}

/** Whether a path stays inside the folder. */
function inside(path: string): boolean {
  if (blank(path)) return false;
  if (path.startsWith("/") || path.startsWith("\\") || /^[A-Za-z]:/.test(path)) return false;
  return !path.split(/[\\/]/).includes("..");
}

/** The texts of a step that may hold references: its work's, then its proofs'. */
function texts(step: Step): { work: string[]; proofs: string[] } {
  const proofs: (string | undefined)[] = [];
  for (const proof of proofsOf(step)) {
    proofs.push(proof.run, proof.check, proof.ask);
    for (const item of proof.needs ?? []) proofs.push(item.path);
  }
  return {
    work: [step.do, step.run].filter(isText),
    proofs: proofs.filter(isText),
  };
}

function proofProblems(step: Step, proof: Proof, add: (reason: Reason, detail?: string) => void): void {
  const fields = PROOF_KIND_FIELDS[proof.by] ?? [];
  if (PROOF_FIELDS.some((key) => key !== "by" && has(proof, key) && !fields.includes(key))) add("proof.fields");
  if (proof.by === "algorithm") {
    const byCommand = has(proof, "run");
    const byNeeds = Array.isArray(proof.needs) && proof.needs.length > 0;
    if (byCommand === byNeeds || (byCommand && blank(proof.run))) add("proof.algorithm");
    for (const item of proof.needs ?? []) {
      if (!inside(item.path)) add("need.path", item.path);
      if (item.need === "files" && item.at_least === 0) add("need.at_least");
      if (item.need === "names" && blank(item.files)) add("need.files");
      if (item.need === "headings" && (item.headings.length === 0 || item.headings.some(blank))) add("need.headings");
    }
  }
  if (proof.by === "agent") {
    if (blank(proof.check)) add("proof.agent");
    if (has(proof, "agent") && has(step, "agent") && proof.agent === step.agent) add("proof.same_agent");
  }
}

/** Checks a plan given as text, and tells every problem. */
export function check(text: string): Report {
  const problems: Problem[] = [];
  const add = (step: string | null, reason: Reason, detail?: string): void => {
    if (problems.some((p) => p.step === step && p.reason === reason)) return;
    const problem: Problem = { reason, step, message: REASONS[reason] };
    if (detail !== undefined) problem.detail = detail;
    problems.push(problem);
  };

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    add(null, "file.invalid", `not JSON: ${error instanceof Error ? error.message : String(error)}`);
    return { problems, mayRun: false };
  }
  const wrong = shape(parsed);
  if (wrong.length) {
    add(null, "file.invalid", wrong.join("; "));
    return { problems, mayRun: false };
  }
  const plan = parsed as Plan;

  if (blank(plan.wish)) add(null, "plan.wish");
  if (plan.steps.length === 0 || plan.steps.length > 200) add(null, "plan.steps");

  const start = plan.start ?? { on: "asked" };
  if (start.on === "schedule") {
    if (start.days.length === 0) add(null, "start.days");
    if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(start.time)) add(null, "start.time");
  }
  if (start.on === "every" && start.minutes === 0) add(null, "start.minutes");
  if (start.on === "files" && start.paths.every(blank)) add(null, "start.paths");

  const limits = plan.limits ?? {};
  if (limits.repeats !== undefined && (limits.repeats < 1 || limits.repeats > 100)) add(null, "limits.repeats");
  if (limits.minutes !== undefined && (limits.minutes < 1 || limits.minutes > 10080)) add(null, "limits.minutes");
  if (limits.cost !== undefined && !(limits.cost > 0)) add(null, "limits.cost");
  if (limits.month !== undefined && !(limits.month > 0)) add(null, "limits.month");

  const seen = new Set<string>();
  plan.steps.forEach((step, n) => {
    const id = step.id || `#${n + 1}`;
    const problem = (reason: Reason, detail?: string): void => add(id, reason, detail);
    if (!/^[a-z0-9-]{1,24}$/.test(step.id) || step.id === "asked") problem("step.id");
    if (seen.has(step.id)) problem("step.duplicate");
    seen.add(step.id);
    if (blank(step.do)) problem("step.do");
    if (step.by === "algorithm" ? blank(step.run) : has(step, "run")) problem("step.run");
    if (step.by === "plan" ? blank(step.plan) : has(step, "plan")) problem("step.plan");
    if (step.by !== "agent" && (has(step, "agent") || has(step, "model") || has(step, "tools"))) problem("step.agent");
    if (has(step, "on_fail") && step.by !== "algorithm") problem("step.on_fail");

    const proofs = proofsOf(step);
    if (step.by === "agent" && proofs.length === 0) problem("proof.missing");
    if ((step.by === "person" || step.by === "plan") && proofs.length) problem("proof.misplaced");
    if (proofs.length > 8) problem("proof.count");
    for (const proof of proofs) proofProblems(step, proof, problem);
  });
  if (problems.length) return { problems, plan, mayRun: false };

  const ids = plan.steps.map((step) => step.id);
  plan.steps.forEach((step, n) => {
    const { work, proofs } = texts(step);
    // A proof comes after the work it proves, so it may also name its own step's answer.
    const lookAt: [string, number][] = [...work.map((t): [string, number] => [t, n]), ...proofs.map((t): [string, number] => [t, n + 1])];
    for (const [text, before] of lookAt) {
      for (const match of text.matchAll(/\{\{\s*([^{}\s]+)\s*\}\}/g)) {
        const name = match[1] ?? "";
        if (name === "asked") continue;
        const at = ids.indexOf(name);
        if (at < 0) add(step.id, "reference.unknown", `{{${name}}}`);
        else if (at >= before) add(step.id, "reference.not_before", `{{${name}}}`);
      }
    }
  });
  return { problems, plan, mayRun: problems.length === 0 };
}
