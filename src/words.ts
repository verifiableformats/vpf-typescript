// A plan as a person reads it: for each step, what to do, who does it and what proves it.

import { type Plan, type Proof, type Step, proofsOf } from "./types.js";

/** One proof, in words. */
export interface ProofWords {
  /** What must happen, such as "A command must pass:". */
  says: string;
  /** The command or the paths, when there are. */
  code?: string;
  /** What an agent must find true, or what the person is asked. */
  quote?: string;
}

/** One step, in words. */
export interface StepWords {
  /** The step's place, from 1. */
  number: number;
  /** The step's id. */
  id: string;
  /** What to do. */
  what: string;
  /** The answers it may give, when it offers choices; empty otherwise. */
  choices: string[];
  /** When it starts and whether it runs, one sentence each; empty when it simply follows the step before it. */
  when: string[];
  /** Who does it, such as "An algorithm runs `make test`". */
  who: string;
  /** What proves it, one line per proof. */
  proofs: ProofWords[];
}

const NONE = {
  person: "Their word stands.",
  algorithm: "The command ends without an error.",
  plan: "The other plan's own proofs.",
  agent: "Nothing yet.",
} as const;

const BEHIND = "If the command fails, an agent fixes what stands in the way, and the command runs again as the proof.";

const UNITS: Record<string, string> = { W: "week", D: "day", H: "hour", M: "minute", S: "second" };

/** Words in a list: "ana", "ana and bruno", "ana, bruno and carla"; or joined by another word. */
function listed(list: string[], lastWith = "and"): string {
  return list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} ${lastWith} ${list[list.length - 1]}`;
}

const idsOf = (ids: string | string[]): string[] => (Array.isArray(ids) ? ids : [ids]);

/** A deadline, in words: "within 7 days", or "by 2027-01-15 18:00 (-03:00)". */
/** What a plan's step asks, in words: ", asked “...”", with named values by name; empty when it asks nothing. */
function askedWords(asked: Step["asked"]): string {
  if (asked === undefined) return "";
  if (typeof asked === "string") return asked.trim() === "" ? "" : `, asked “${asked}”`;
  const said = Object.keys(asked)
    .sort()
    .map((name) => {
      const value = asked[name];
      return `${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`;
    });
  return `, asked “${said.join(", ")}”`;
}

export function deadlineWords(text: string): string {
  return `${text.startsWith("P") ? "within" : "by"} ${timeWords(text)}`;
}

/**
 * The soonest a step may start, in words: "Not before 7 days after slab.", or "Not before 2027-03-10 08:00 (-03:00).".
 * `waits` are the steps it waits for first, as written.
 */
function notBeforeWords(text: string, waits: string[]): string {
  if (!text.startsWith("P")) return `Not before ${timeWords(text)}.`;
  return `Not before ${timeWords(text)} after ${waits.length ? listed(waits) : "the run starts"}.`;
}

/** A duration in words, "7 days", or a date and time, "2027-01-15 18:00 (-03:00)". */
function timeWords(text: string): string {
  if (text.startsWith("P")) {
    const parts = [...text.replace("T", "").matchAll(/(\d+)([WDHMS])/g)]
      .map((part) => [Number(part[1]), UNITS[part[2] ?? ""] ?? ""] as const)
      .filter(([number]) => number > 0)
      .map(([number, unit]) => `${number} ${unit}${number === 1 ? "" : "s"}`);
    return listed(parts);
  }
  const [date = "", time = ""] = text.split("T");
  const zone = /(Z|[+-]\d{2}:\d{2})$/.exec(time)?.[1] ?? "";
  return `${date} ${time.slice(0, 5)} (${zone === "Z" ? "UTC" : zone})`;
}

/** When a step starts and whether it runs, in words. */
function whenWords(step: Step, waits: string[]): string[] {
  const said: string[] = [];
  if (step.after !== undefined) {
    said.push(step.after.length ? `After ${listed(step.after)}.` : "At the start of the run, beside the other steps.");
  }
  for (const [id, answer] of Object.entries(step.when ?? {})) said.push(`Only when ${id} answers “${answer}”.`);
  if (step.for_each !== undefined && step.for_each.trim() !== "") {
    said.push(`Once for each item of ${step.for_each}, ${step.one_by_one === true ? "one after the other" : "all at the same time"}.`);
  }
  if (step.not_before !== undefined && step.not_before.trim() !== "") said.push(notBeforeWords(step.not_before, waits));
  if (step.deadline !== undefined && step.deadline.trim() !== "") {
    said.push(`It must be done ${deadlineWords(step.deadline)}.`);
  }
  if (step.irreversible === true) said.push("It cannot be undone: the person who asked approves before it starts.");
  return said;
}

function proofWords(proof: Proof): ProofWords {
  if (proof.by === "algorithm") {
    if (proof.run !== undefined) return { says: "A command must pass:", code: proof.run };
    return { says: "These must be there:", code: (proof.needs ?? []).map((need) => need.path).join(", ") };
  }
  if (proof.by === "agent") {
    const says = (proof.tools ?? []).includes("internet")
      ? "Another agent, which may read the web, must find this true:"
      : "Another agent must find this true:";
    return proof.check === undefined ? { says } : { says, quote: proof.check };
  }
  // Any one of a group answers for all.
  const who = proof.person === undefined ? "The person who asked" : listed(idsOf(proof.person), "or");
  if (proof.ask !== undefined && proof.ask.trim() !== "") return { says: `${who} answers yes to:`, quote: proof.ask };
  return { says: `${who} approves.` };
}

/** The steps of a plan, in words. */
export function words(plan: Plan): StepWords[] {
  return plan.steps.map((step, n) => {
    const who = {
      agent: "An agent",
      algorithm: `An algorithm runs \`${step.run ?? ""}\``,
      person:
        step.person === undefined
          ? "The person who asked"
          : `${listed(idsOf(step.person))}${idsOf(step.person).length > 1 ? ", together" : ""}`,
      plan: `Another plan: \`${step.plan ?? ""}\`${
        askedWords(step.asked)
      }`,
    }[step.by];
    const proofs = proofsOf(step).flatMap((proof) => [
      proofWords(proof),
      ...Object.entries(proof.when ?? {}).map(([id, answer]) => ({ says: `Only when ${id} answers “${answer}”.` })),
      ...(proof.back_to !== undefined && proof.back_to.length > 0
        ? [{ says: `If it refuses, the work may go back to ${listed(proof.back_to, "or")}.` }]
        : []),
    ]);
    if (proofs.length === 0) proofs.push({ says: NONE[step.by] });
    if (step.on_fail === "agent") proofs.push({ says: BEHIND });
    return {
      number: n + 1,
      id: step.id,
      what: step.do,
      choices: step.choices ?? [],
      when: whenWords(step, step.after ?? (n > 0 ? [plan.steps[n - 1]!.id] : [])),
      who,
      proofs,
    };
  });
}

/** One proof on one line. */
export function proofLine(proof: ProofWords): string {
  let line = proof.says;
  if (proof.code !== undefined) line += ` \`${proof.code}\``;
  if (proof.quote !== undefined) line += ` “${proof.quote}”`;
  return line;
}

/** The plan in words, as plain text. */
export function wordsText(plan: Plan): string {
  let text = `The wish: ${plan.wish}\n`;
  for (const step of words(plan)) {
    text += `\nStep ${step.number} · ${step.id}\n  What to do:     ${step.what}\n`;
    if (step.choices.length) text += `  Answers one of: ${step.choices.join(", ")}\n`;
    step.when.forEach((when, i) => {
      text += `  ${(i === 0 ? "When:" : "").padEnd(15)} ${when}\n`;
    });
    text += `  Who does it:    ${step.who}\n`;
    step.proofs.forEach((proof, i) => {
      const label = i === 0 ? "What proves it:" : "";
      text += `  ${label.padEnd(15)} ${proofLine(proof)}\n`;
    });
  }
  return text;
}
