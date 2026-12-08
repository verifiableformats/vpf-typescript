# VPF for TypeScript

Read, check and show plans in the [Verifiable Plan Format](https://verifiableformats.org/vpf/) (VPF), from TypeScript
and JavaScript. Every step of a plan says what is wanted, who does it and what proves it is done.

```sh
npm install @verifiableformats/vpf
```

Versions up to 0.5.0 were published as `@verifiableplanformat/vpf`, which is now deprecated; 0.5.0 is the same code
under both names.

## Check a plan

```ts
import { check, describeProblem } from "@verifiableformats/vpf";

const report = check(text);
if (report.mayRun) {
  console.log(report.plan?.wish);
} else {
  for (const problem of report.problems) console.log(describeProblem(problem));
}
```

`check` tells every problem the specification names, each with its reason (such as `step.id`), the step it is
about (`null` for the whole plan), its sentence and, at times, a detail. A plan with problems may not run.

## Show a plan in words

```ts
import { check, words, wordsText } from "@verifiableformats/vpf";

const plan = check(text).plan;
if (plan) {
  console.log(wordsText(plan)); // the plan as plain text
  console.log(words(plan)); // the same, step by step, as data
}
```

## The command

```sh
npx @verifiableformats/vpf check plan.vpf.json      # every problem; ends with 1 when a plan may not run
npx @verifiableformats/vpf check --json *.vpf.json  # the same, in JSON
npx @verifiableformats/vpf show plan.vpf.json       # the plan in words
```

The command, its output and the words are the same as those of the
[Rust SDK](https://github.com/verifiableformats/vpf-rust).

## Conformance

`conformance/` and `examples/` are copied from the [specification](https://github.com/verifiableformats/vpf),
and the tests check every case and every example. `scripts/sync-conformance.sh path/to/vpf` copies them again.

## Development

```sh
npm ci
npm test
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org) and carry a `Signed-off-by` line.

## License

[Apache License 2.0](LICENSE).
