// A plan in VPF 1.1, as its JSON holds it.

/** The `$schema` of every plan in VPF 1.1. */
export const SCHEMA = "vpf/1.1";

/** Who does a step. */
export type By = "agent" | "algorithm" | "person" | "plan";

/** Who proves work. */
export type Prover = "algorithm" | "agent" | "person";

/** A kind of tools an agent may use. */
export type Tool = "read" | "write" | "commands" | "internet" | "screen";

/** A JSON value. */
export type Json = string | number | boolean | null | Json[] | { [name: string]: Json };

/** A day of the week. */
export type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** The dates between which runs start, which any start may have. */
export interface StartDates {
  /** No run starts before this date and time with its offset. */
  from?: string;
  /** No run starts after this date and time with its offset; a run already going goes on. */
  until?: string;
}

/** When a run starts. `{ on: "asked" }` when a plan has none. */
export type Start = StartDates &
  (
    | { on: "asked" }
    | { on: "schedule"; days?: Day[]; dates?: number[]; time: string }
    | { on: "every"; minutes: number }
    | { on: "files"; paths: string[] }
    | { on: "request" }
  );

/** How far one run may go. */
export interface Limits {
  /** How many times refused work may be done again before the person is asked. 3 when absent. */
  repeats?: number;
  /** When a run must be done: a date and time with its offset, or a duration from its start. No limit when absent. */
  deadline?: string;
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
  /** For an agent: the only kinds of tools it may use, of `read` and `internet`. `read` alone when absent. */
  tools?: Tool[];
  /** For a person: what they are asked. */
  ask?: string;
  /** For a person: the person or the group asked, where any one answers for all. The person who asked when absent. */
  person?: string | string[];
  /** Earlier steps a refusal may send the work back to. */
  back_to?: string[];
  /** The one answer of its own step, or of a step its step waits for, it is asked for, as `{ step: "answer" }`. */
  when?: Record<string, string>;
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
  /** The earlier steps it waits for. When absent, it waits for the step written before it. */
  after?: string[];
  /** When it must be done: a date and time with its offset, or a duration from its start. */
  deadline?: string;
  /** The soonest it may start: a date and time with its offset, or a wait after the steps it waits for. */
  not_before?: string;
  /** The answers it may give, one of which it gives. */
  choices?: string[];
  /** The one answer of an earlier step it is done for, as `{ step: "answer" }`. */
  when?: Record<string, string>;
  /** The earlier step for each item of whose answer it is done. */
  for_each?: string;
  /** With `for_each`, `true` does the items one after the other. */
  one_by_one?: boolean;
  /** `true` when its work cannot be undone: the person approves before it starts. */
  irreversible?: boolean;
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
  /** For a person: the person or the group that does it. The person who asked when absent. */
  person?: string | string[];
  /** For a plan: the other plan's name. */
  plan?: string;
  /** For a plan: what it is asked, its `{{asked}}`: a text, or named values read as `{{asked.name}}`. The step's `do` when absent. */
  asked?: string | { [name: string]: Json };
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
