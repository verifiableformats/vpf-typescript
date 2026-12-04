// The checker of VPF 1.1.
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
  schedule: ["days", "dates", "time"],
  every: ["minutes"],
  files: ["paths"],
  request: [],
};
/** The fields of a start that it may leave out. */
const START_OPTIONAL = ["days", "dates"];
const NEED: Record<string, { required: string[]; optional: string[] }> = {
  files: { required: ["path"], optional: ["at_least"] },
  folder: { required: ["path"], optional: [] },
  names: { required: ["path", "files"], optional: [] },
  headings: { required: ["path", "headings"], optional: [] },
  repository: { required: ["path"], optional: ["branch"] },
};
const STEP_FIELDS = [
  "id", "do", "by", "proof", "after", "deadline", "not_before", "choices", "when", "for_each", "one_by_one", "irreversible",
  "run", "on_fail", "agent", "model", "tools", "person", "plan", "asked",
];
const PROOF_FIELDS = ["by", "run", "needs", "check", "agent", "model", "tools", "ask", "person", "back_to", "when"];
const PROOF_KIND_FIELDS: Record<string, string[]> = {
  algorithm: ["run", "needs"],
  agent: ["check", "agent", "model", "tools"],
  person: ["ask", "person"],
};

const has = (object: object, key: string): boolean => Object.prototype.hasOwnProperty.call(object, key);
const isObject = (value: unknown): value is Value =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isCount = (value: unknown): boolean => Number.isInteger(value) && (value as number) >= 0;
const isTexts = (value: unknown): boolean => Array.isArray(value) && value.every(isText);
const isIds = (value: unknown): boolean => isText(value) || isTexts(value);
const isAnswers = (value: unknown): boolean => isObject(value) && Object.values(value).every(isText);
const blank = (value: unknown): boolean => !isText(value) || value.trim() === "";
const oneOf =
  (allowed: string[]): Test =>
  (value) =>
    isText(value) && allowed.includes(value);

/** What makes a parsed file not a plan, as short details; empty when it is one. */
function shape(plan: unknown): string[] {
  const wrong: string[] = [];
  const only = (object: Value, allowed: string[], where: string): void => {
    for (const key of Object.keys(object)) if (!allowed.includes(key)) wrong.push(`${where}${key} is not a field of VPF 1.1`);
  };
  const need = (object: Value, key: string, test: Test, where: string): void => {
    if (!has(object, key)) wrong.push(`${where}${key} is missing`);
    else if (!test(object[key])) wrong.push(`${where}${key} has the wrong type`);
  };
  const may = (object: Value, key: string, test: Test, where: string): void => {
    if (has(object, key) && !test(object[key])) wrong.push(`${where}${key} has the wrong type`);
  };

  if (!isObject(plan)) return ["the file is not one object"];
  if (plan["$schema"] !== "vpf/1.1") {
    return [has(plan, "$schema") ? `$schema is ${JSON.stringify(plan["$schema"])}, not "vpf/1.1"` : "$schema is missing"];
  }
  only(plan, ["$schema", "wish", "start", "limits", "steps"], "");
  need(plan, "wish", isText, "");
  need(plan, "steps", Array.isArray, "");

  if (has(plan, "start")) {
    const start = plan["start"];
    const fields = isObject(start) && isText(start["on"]) && has(START, start["on"]) ? START[start["on"]] : undefined;
    if (!isObject(start) || fields === undefined) wrong.push("start.on is not a kind of start");
    else {
      only(start, ["on", "from", "until", ...fields], "start.");
      may(start, "from", isText, "start.");
      may(start, "until", isText, "start.");
      const tests: Record<string, Test> = {
        days: (v) => Array.isArray(v) && v.every(oneOf(DAYS)),
        dates: (v) => Array.isArray(v) && v.every(Number.isInteger),
        time: isText,
        minutes: isCount,
        paths: isTexts,
      };
      for (const key of fields) (START_OPTIONAL.includes(key) ? may : need)(start, key, tests[key] ?? isText, "start.");
    }
  }
  if (has(plan, "limits")) {
    const limits = plan["limits"];
    if (!isObject(limits)) wrong.push("limits has the wrong type");
    else {
      only(limits, ["repeats", "deadline", "cost", "month"], "limits.");
      may(limits, "repeats", isCount, "limits.");
      may(limits, "deadline", isText, "limits.");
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
    for (const key of ["run", "agent", "model", "plan", "deadline", "not_before", "for_each"]) {
      may(step, key, isText, where);
    }
    may(step, "asked", (v) => isText(v) || isObject(v), where);
    may(step, "one_by_one", (v) => typeof v === "boolean", where);
    may(step, "irreversible", (v) => typeof v === "boolean", where);
    for (const key of ["after", "choices"]) may(step, key, isTexts, where);
    may(step, "when", isAnswers, where);
    may(step, "person", isIds, where);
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
      may(item, "person", isIds, `${where}proof.`);
      may(item, "tools", (v) => Array.isArray(v) && v.every(oneOf(TOOLS)), `${where}proof.`);
      may(item, "back_to", isTexts, `${where}proof.`);
      may(item, "when", isAnswers, `${where}proof.`);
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

/** The moment a date and time names, in seconds since 1970 in UTC, or undefined for another text. */
function instant(text: string): number | undefined {
  if (text.startsWith("P") || !isDeadline(text)) return undefined;
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(?:Z|([+-])(\d{2}):(\d{2}))$/.exec(text);
  if (!parts) return undefined;
  const [year, month, day, hour, minute, second, offsetHour, offsetMinute] = [1, 2, 3, 4, 5, 6, 8, 9].map((at) =>
    Number(parts[at] ?? 0),
  );
  const offset = (parts[7] === "-" ? -1 : 1) * (offsetHour! * 3600 + offsetMinute! * 60);
  return Date.UTC(year!, month! - 1, day!, hour!, minute!, second!) / 1000 - offset;
}

/** Whether a text is a deadline: a date and time with its offset, or a duration above zero. */
export function isDeadline(text: string): boolean {
  const duration = /^P(?:(\d+)W|(?:(\d+)D)?(?:T(\d+H)?(\d+M)?(\d+S)?)?)$/.exec(text);
  if (duration) {
    if (text.endsWith("T")) return false;
    const numbers = duration.slice(1).filter((part) => part !== undefined);
    return numbers.some((part) => /[1-9]/.test(part));
  }
  const date = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(text);
  if (!date) return false;
  const [year, month, day, hour, minute, second, offsetHour, offsetMinute] = date
    .slice(1)
    .map((part) => (part === undefined ? 0 : Number(part)));
  const leap = year! % 4 === 0 && (year! % 100 !== 0 || year! % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month! - 1] ?? 0;
  return (
    month! >= 1 && month! <= 12 && day! >= 1 && day! <= days &&
    hour! <= 23 && minute! <= 59 && second! <= 59 && offsetHour! <= 23 && offsetMinute! <= 59
  );
}

/**
 * For each step, the places of the steps it waits for: those its `after` names, or the step written before it, and
 * every step those wait for in turn. A name that is not an earlier step is left out.
 */
export function waitedFor(steps: Step[]): Set<number>[] {
  const ids = steps.map((step) => step.id);
  const waited: Set<number>[] = [];
  steps.forEach((step, n) => {
    const direct = Array.isArray(step.after)
      ? step.after.map((name) => ids.indexOf(name)).filter((at) => at >= 0 && at < n)
      : n > 0
        ? [n - 1]
        : [];
    const all = new Set<number>();
    for (const at of direct) {
      all.add(at);
      for (const before of waited[at] ?? []) all.add(before);
    }
    waited.push(all);
  });
  return waited;
}

/** Whether ids name one person or more, none blank and none twice. */
function goodIds(ids: string | string[]): boolean {
  const list = isText(ids) ? [ids] : ids;
  return list.length > 0 && !list.some(blank) && new Set(list).size === list.length;
}

/** The problems of when a step is done: whom it waits for, its deadline, its choices, its answer and its items. */
function orderProblems(plan: Plan, n: number, waited: Set<number>, add: (reason: Reason) => void): void {
  const step = plan.steps[n]!;
  const ids = plan.steps.map((other) => other.id);
  if (step.after !== undefined) {
    const earlier = ids.slice(0, n);
    if (step.after.some((name) => !earlier.includes(name)) || new Set(step.after).size !== step.after.length) {
      add("step.after");
    }
  }
  if (step.deadline !== undefined && !isDeadline(step.deadline)) add("step.deadline");
  if (step.not_before !== undefined) {
    const soonest = instant(step.not_before);
    const deadline = step.deadline === undefined ? undefined : instant(step.deadline);
    const late = soonest !== undefined && deadline !== undefined && soonest >= deadline;
    if (!isDeadline(step.not_before) || late) add("step.not_before");
  }
  const choices = step.choices;
  const twice = (list: string[]): boolean => new Set(list).size !== list.length;
  if (choices !== undefined && (choices.length < 2 || choices.some(blank) || twice(choices))) add("step.choices");
  // Whether `when` is one answer of a step this step waits for, or of this step for a proof, that has that choice.
  const forOneAnswer = (when: Record<string, string>, own: boolean): boolean => {
    const entries = Object.entries(when);
    const [name, answer] = entries[0] ?? ["", ""];
    const at = ids.indexOf(name);
    const offered = plan.steps[at]?.choices ?? [];
    return entries.length === 1 && (waited.has(at) || (own && at === n)) && offered.includes(answer);
  };
  if (step.when !== undefined && !forOneAnswer(step.when, false)) add("step.when");
  for (const proof of proofsOf(step)) {
    if (proof.when !== undefined && !forOneAnswer(proof.when, true)) add("proof.when");
  }
  if (step.for_each !== undefined && !waited.has(ids.indexOf(step.for_each))) add("step.for_each");
  if (step.one_by_one !== undefined && step.for_each === undefined) add("step.one_by_one");
  for (const back of proofsOf(step).map((proof) => proof.back_to)) {
    if (back === undefined) continue;
    const waits = back.every((name) => waited.has(ids.indexOf(name)) && plan.steps[ids.indexOf(name)]?.irreversible !== true);
    if (back.length === 0 || new Set(back).size !== back.length || !waits || step.for_each !== undefined) {
      add("proof.back_to");
    }
  }
}

/** The texts of a step that may hold references: its work's, then its proofs'. */
/** The ids of who does a step or a proof, as a list. */
const idsOf = (ids: string | string[] | undefined): string[] =>
  ids === undefined ? [] : typeof ids === "string" ? [ids] : ids;

/** Every text inside a JSON value: itself, or the texts of its items and fields, however deep. */
function textsIn(value: unknown): string[] {
  if (isText(value)) return [value];
  if (Array.isArray(value)) return value.flatMap(textsIn);
  if (isObject(value)) return Object.values(value).flatMap(textsIn);
  return [];
}

/** Whether what a plan's step asks says nothing: a blank text, an object with no field, or a blank name. */
function asksNothing(asked: Step["asked"]): boolean {
  if (asked === undefined) return false;
  if (typeof asked === "string") return blank(asked);
  const names = Object.keys(asked);
  return names.length === 0 || names.some(blank);
}

function texts(step: Step): { work: string[]; proofs: string[] } {
  const proofs: (string | undefined)[] = [];
  for (const proof of proofsOf(step)) {
    proofs.push(proof.run, proof.check, proof.ask, proof.agent, ...idsOf(proof.person));
    for (const item of proof.needs ?? []) proofs.push(item.path);
  }
  return {
    work: [step.do, ...textsIn(step.asked), step.run, step.agent, ...idsOf(step.person)].filter(isText),
    proofs: proofs.filter(isText),
  };
}

function proofProblems(step: Step, proof: Proof, add: (reason: Reason, detail?: string) => void): void {
  const fields = PROOF_KIND_FIELDS[proof.by] ?? [];
  const stray = (key: string): boolean =>
    !["by", "back_to", "when"].includes(key) && has(proof, key) && !fields.includes(key);
  if (PROOF_FIELDS.some(stray)) add("proof.fields");
  if (proof.by === "person" && proof.person !== undefined && !goodIds(proof.person)) add("proof.person");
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
    if ((proof.tools ?? []).some((tool) => tool !== "read" && tool !== "internet")) add("proof.tools");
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
    const dates = start.dates ?? [];
    if ((start.days ?? []).length + dates.length === 0) add(null, "start.days");
    if (dates.some((d) => d < 1 || d > 31) || new Set(dates).size !== dates.length) add(null, "start.dates");
    if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(start.time)) add(null, "start.time");
  }
  if (start.on === "every" && start.minutes === 0) add(null, "start.minutes");
  if (start.on === "files" && start.paths.every(blank)) add(null, "start.paths");
  const from = start.from === undefined ? undefined : instant(start.from);
  if (start.from !== undefined && from === undefined) add(null, "start.from");
  if (start.until !== undefined) {
    const until = instant(start.until);
    if (until === undefined || (from !== undefined && until <= from)) add(null, "start.until");
  }

  const limits = plan.limits ?? {};
  if (limits.repeats !== undefined && (limits.repeats < 1 || limits.repeats > 100)) add(null, "limits.repeats");
  if (limits.deadline !== undefined && !isDeadline(limits.deadline)) add(null, "limits.deadline");
  if (limits.cost !== undefined && !(limits.cost > 0)) add(null, "limits.cost");
  if (limits.month !== undefined && !(limits.month > 0)) add(null, "limits.month");

  const waited = waitedFor(plan.steps);
  const seen = new Set<string>();
  plan.steps.forEach((step, n) => {
    const id = step.id || `#${n + 1}`;
    const problem = (reason: Reason, detail?: string): void => add(id, reason, detail);
    if (!/^[a-z0-9-]{1,24}$/.test(step.id) || step.id === "asked" || step.id === "item") problem("step.id");
    if (seen.has(step.id)) problem("step.duplicate");
    seen.add(step.id);
    if (blank(step.do)) problem("step.do");
    if (step.by === "algorithm" ? blank(step.run) : has(step, "run")) problem("step.run");
    const asksBlank = asksNothing(step.asked);
    if (step.by === "plan" ? blank(step.plan) || asksBlank : has(step, "plan") || has(step, "asked")) problem("step.plan");
    if (step.by !== "agent" && (has(step, "agent") || has(step, "model") || has(step, "tools"))) problem("step.agent");
    if (has(step, "on_fail") && step.by !== "algorithm") problem("step.on_fail");
    if (step.person !== undefined && (step.by !== "person" || !goodIds(step.person))) problem("step.person");
    orderProblems(plan, n, waited[n] ?? new Set(), problem);

    const proofs = proofsOf(step);
    if (step.by === "agent" && proofs.every((proof) => proof.when !== undefined)) problem("proof.missing");
    if (proofs.length > 8) problem("proof.count");
    for (const proof of proofs) proofProblems(step, proof, problem);
  });
  if (problems.length) return { problems, plan, mayRun: false };

  const ids = plan.steps.map((step) => step.id);
  plan.steps.forEach((step, n) => {
    const { work, proofs } = texts(step);
    // A proof comes after the work it proves, so it may also name its own step's answer.
    const lookAt: [string, boolean][] = [
      ...work.map((t): [string, boolean] => [t, false]),
      ...proofs.map((t): [string, boolean] => [t, true]),
    ];
    for (const [text, inProof] of lookAt) {
      for (const match of text.matchAll(/\{\{\s*([^{}\s]+)\s*\}\}/g)) {
        const name = match[1] ?? "";
        const [base = "", ...fields] = name.split(".");
        const shown = `{{${name}}}`;
        if (fields.some((field) => field === "")) {
          add(step.id, "reference.unknown", shown);
          continue;
        }
        if (base === "asked") continue;
        if (base === "item") {
          if (step.for_each === undefined) add(step.id, "reference.item", shown);
          continue;
        }
        const at = ids.indexOf(base);
        if (at < 0) add(step.id, "reference.unknown", shown);
        else if (waited[n]?.has(at) || (inProof && at === n)) continue;
        else if (at > n || (at === n && !inProof)) add(step.id, "reference.not_before", shown);
        else add(step.id, "reference.not_waited", shown);
      }
    }
  });
  return { problems, plan, mayRun: problems.length === 0 };
}
