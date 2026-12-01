// A plan as a person reads it: for each step, what to do, who does it and what proves it.

import { type Plan, type Proof, proofsOf } from "./types.js";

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

function proofWords(proof: Proof): ProofWords {
  if (proof.by === "algorithm") {
    if (proof.run !== undefined) return { says: "A command must pass:", code: proof.run };
    return { says: "These must be there:", code: (proof.needs ?? []).map((need) => need.path).join(", ") };
  }
  if (proof.by === "agent") {
    return proof.check === undefined
      ? { says: "Another agent must find this true:" }
      : { says: "Another agent must find this true:", quote: proof.check };
  }
  if (proof.ask !== undefined && proof.ask.trim() !== "") return { says: "The person answers yes to:", quote: proof.ask };
  return { says: "The person approves." };
}

/** The steps of a plan, in words. */
export function words(plan: Plan): StepWords[] {
  return plan.steps.map((step, n) => {
    const who = {
      agent: "An agent",
      algorithm: `An algorithm runs \`${step.run ?? ""}\``,
      person: "A person",
      plan: `Another plan: \`${step.plan ?? ""}\``,
    }[step.by];
    const proofs = proofsOf(step).map(proofWords);
    if (proofs.length === 0) proofs.push({ says: NONE[step.by] });
    if (step.on_fail === "agent") proofs.push({ says: BEHIND });
    return { number: n + 1, id: step.id, what: step.do, who, proofs };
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
    text += `\nStep ${step.number} · ${step.id}\n  What to do:     ${step.what}\n  Who does it:    ${step.who}\n`;
    step.proofs.forEach((proof, i) => {
      const label = i === 0 ? "What proves it:" : "";
      text += `  ${label.padEnd(15)} ${proofLine(proof)}\n`;
    });
  }
  return text;
}
