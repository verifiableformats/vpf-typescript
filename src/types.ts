// A plan in VPF 1, as its JSON holds it.

/** The `$schema` of every plan in VPF 1. */
export const SCHEMA = "vpf/1";

/** Who does a step. */
export type By = "agent" | "algorithm" | "person" | "plan";

/** Who proves work. */
export type Prover = "algorithm" | "agent" | "person";

/** A kind of tools an agent may use. */
export type Tool = "read" | "write" | "commands" | "internet" | "screen";

/** A day of the week. */
export type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** When a run starts. `{ on: "asked" }` when a plan has none. */
export type Start =
  | { on: "asked" }
  | { on: "schedule"; days: Day[]; time: string }
  | { on: "every"; minutes: number }
  | { on: "files"; paths: string[] }
  | { on: "request" };

/** How far one run may go. */
export interface Limits {
  /** How many times refused work may be done again before the person is asked. 3 when absent. */
  repeats?: number;
  /** The longest a run may take, in minutes. 60 when absent. */
  minutes?: number;
  /** The most one run may cost. */
  cost?: number;
  /** The most all runs may cost in a calendar month. */
  month?: number;
}

/** One thing the work must leave in the folder. */
export type Need =
  | { need: "files"; path: string; at_least?: number }
  | { need: "folder"; path: string }
  | { need: "names"; path: string; files: string }
  | { need: "headings"; path: string; headings: string[] }
  | { need: "repository"; path: string; branch?: string };

/** What proves a step's work. */
export interface Proof {
  by: Prover;
  /** For an algorithm: a command that must end with 0. */
  run?: string;
  /** For an algorithm: what the folder must hold. */
  needs?: Need[];
  /** For an agent: what it must find true. */
  check?: string;
  /** For an agent: which agent proves. */
  agent?: string;
  /** For an agent: the model it uses. */
  model?: string;
  /** For a person: what they are asked. */
  ask?: string;
}

/** One step of a plan. */
export interface Step {
  /** What the other steps call it. */
  id: string;
  /** What to do, in words. */
  do: string;
  /** Who does it. */
  by: By;
  /** One proof, or a list asked in order. */
  proof?: Proof | Proof[];
  /** For an algorithm: the command line. */
  run?: string;
  /** For an algorithm: an agent behind the command. */
  on_fail?: "agent";
  /** For an agent: which one. */
  agent?: string;
  /** For an agent: the model it uses. */
  model?: string;
  /** For an agent: the only kinds of tools it may use. */
  tools?: Tool[];
  /** For a plan: the other plan's name. */
  plan?: string;
}

/** A plan: a wish, and the steps that get there. */
export interface Plan {
  $schema: typeof SCHEMA;
  /** What the person wishes, in words. */
  wish: string;
  start?: Start;
  limits?: Limits;
  steps: Step[];
}

/** The proofs of a step, as a list. */
export function proofsOf(step: Step): Proof[] {
  if (step.proof === undefined) return [];
  return Array.isArray(step.proof) ? step.proof : [step.proof];
}
