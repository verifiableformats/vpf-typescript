#!/usr/bin/env node
// `vpf`: check plans in the Verifiable Plan Format and show them in words.

import { readFileSync } from "node:fs";

import { check, describeProblem, type Report } from "./check.js";
import { wordsText } from "./words.js";

/** The version of this checker, as in its package. */
const VERSION = "0.4.0";

const USAGE = `Usage: vpf check [--json] <files...>
       vpf show <file>

  check   Check plans and tell every problem. Ends with 1 when a plan may not run.
  show    Say a plan in words: for each step, what to do, who does it and what proves it.
`;

function read(file: string): string | undefined {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    process.stderr.write(`vpf: cannot read ${file}: ${reason}\n`);
    return undefined;
  }
}

function printProblems(file: string, report: Report): void {
  const count = report.problems.length;
  process.stdout.write(`${file}: ${count} ${count === 1 ? "problem" : "problems"}\n`);
  for (const problem of report.problems) process.stdout.write(`  ${describeProblem(problem)}\n`);
  if (report.problems.some((problem) => problem.detail?.includes("is not a field of VPF 1.1"))) {
    process.stdout.write(`  This is vpf ${VERSION}, and VPF 1.1 is still a draft: a newer vpf may know a field this one does not.\n`);
  }
}

function checkFiles(files: string[], json: boolean): number {
  const answers: unknown[] = [];
  let allRun = true;
  for (const file of files) {
    const text = read(file);
    if (text === undefined) return 2;
    const report = check(text);
    allRun &&= report.mayRun;
    if (json) {
      answers.push({
        file,
        may_run: report.mayRun,
        problems: report.problems.map((p) => ({ reason: p.reason, step: p.step, message: p.message, detail: p.detail ?? null })),
      });
    } else if (report.mayRun) {
      process.stdout.write(`${file}: no problems, it may run\n`);
    } else {
      printProblems(file, report);
    }
  }
  if (json) process.stdout.write(`${JSON.stringify(answers, null, 2)}\n`);
  return allRun ? 0 : 1;
}

function show(file: string): number {
  const text = read(file);
  if (text === undefined) return 2;
  const report = check(text);
  if (report.plan && report.mayRun) {
    process.stdout.write(wordsText(report.plan));
    return 0;
  }
  printProblems(file, report);
  return 1;
}

function main(args: string[]): number {
  const [command, ...rest] = args;
  if (command === "check") {
    const json = rest.includes("--json");
    const files = rest.filter((arg) => arg !== "--json");
    if (files.length) return checkFiles(files, json);
  }
  if (command === "show" && rest.length === 1 && rest[0] !== undefined) return show(rest[0]);
  if (command === "--version" || command === "-V") {
    process.stdout.write(`vpf ${VERSION}\n`);
    return 0;
  }
  if (command === "--help" || command === "-h") {
    process.stdout.write(USAGE);
    return 0;
  }
  process.stderr.write(USAGE);
  return 2;
}

process.exitCode = main(process.argv.slice(2));
