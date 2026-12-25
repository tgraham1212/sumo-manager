# How Requirements Work

A requirement is one sentence that says what the game or project must do. Each is written in an OpenSpec document and read by a tool as an object: something software can follow, check, and question when a change puts it in doubt. The format is adapted from the NASA Systems Engineering Handbook, Appendix C.

- **Code:** `tools/req/`
- **Runs:** before every commit, and on GitHub for every pull request
- **Records:** `openspec/specs/` (the requirements), `openspec/requirements.lock.json` (their recorded revisions), `openspec/glossary.md`, `openspec/retired-requirements.md` and `openspec/inspection-checklist.md`

## Commands

| To | Run |
|---|---|
| See one requirement as a card | `uv run python -m tools.req show Project.1.2` |
| See everything above and below one, before editing it | `uv run python -m tools.req impact Project.1` |
| List requirements | `uv run python -m tools.req list --doubt` |
| Check every rule | `uv run python -m tools.req check` |
| Record revisions after a change is archived | `uv run python -m tools.req lock` |
| Write every object as JSON | `uv run python -m tools.req export objects.json` |

`list` also takes `--state`, `--criticality`, `--need` and `--method`. Test results come from the latest `uv run pytest`. After a run of only some tests, the others show as "not run".

## Format

A need is level 0. It has a name in place of a number, and lives in `openspec/specs/needs/spec.md`:

```markdown
### Requirement: Bouts Believable bouts
The game SHALL decide each bout from the abilities of the 2 wrestlers in it.

**Rationale:** A manager's choices matter only if ability decides results.
**Verified by:** Children
**Criticality:** Medium
**Revision:** 1

#### Scenario: A favorite
- **WHEN** a much stronger wrestler meets a much weaker one many times
- **THEN** the stronger one wins most of the bouts
```

Every other requirement traces to a need, directly or through its parents:

```markdown
### Requirement: Bouts.1 Same seed, same result
The bout engine SHALL return the same result for the same seed and inputs in 100% of runs.

**Rationale:** A reported bug can be replayed exactly.
**Traces to:** Bouts@1
**Verified by:** Test: `tests/test_bout.py::test_same_seed` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Replay
- **WHEN** a bout is run twice with seed 7 and the same 2 wrestlers
- **THEN** both runs give the same winner and winning technique
```

| Part | Meaning |
|---|---|
| ID | A need's name, then numbers. A requirement takes its primary parent's ID plus the next unused number. IDs are permanent. One that moves to another primary parent gets a new ID, and the old one is retired. |
| Traces to | Parents, primary first, separated by semicolons. `@1` is the parent's revision when the link was last reviewed. |
| Verified by | How it is proven, and `@1`, this requirement's revision when that was confirmed. |
| Criticality | High: a failure would corrupt a save, make a world unrepeatable, let a wrong world pass its checks, or expose private information. Otherwise Medium or Low. |
| Revision | Rises by 1 when the statement or a scenario changes. |
| TBR | "To be resolved": a date, then what is still open. |

The order is the statement, the fields, then the scenarios. The check is strict about this: headings must match the examples letter for letter, and text that fits no part is a break. Otherwise it would sit in the document with nothing checking it.

Every number needs its unit or noun: `5 s`, `3-5 bouts`, `10 × 10 m`, `1 in 10 bouts`, `1 or more secrets`. A bare range such as "between 0 and 1" is a break; write "0% to 100%".

### Ways to Verify

| Method | Written as |
|---|---|
| Test | ``Test: `path::name` @1``. For more tests in the same file, add `` , `::name` `` before the `@1`. |
| Inspection | `Inspection: "Row name" @1`, a row in the inspection checklist that lists this ID and revision, with a date and a result that starts with "Passed" |
| Demonstration | `Demonstration: "Row name" @1`, also a checklist row |
| Analysis | `Analysis: the reasoning @1` |
| Gap | `Gap: what would verify it`, with a TBR line |
| Children | For needs only |

### TypeScript Tests

A TypeScript or JavaScript test is named by its file and the name it is given. The groups around it come first:

``Test: `game/clock.test.ts::clock::counts down` @1``

```ts
describe("clock", () => {
  test("counts down", () => { /* ... */ });
});
```

The check reads these files with a parser, and accepts a test only when it can see that the test would run:

- It is a plain `test` or `it` call with a fixed name and a function written in place. It sits at the top of the file or directly inside `describe` or `suite`.
- Neither it nor a group around it uses `skip` or `todo`, or has options the check cannot read.

Tests in a language other than Python, TypeScript and JavaScript are refused until the check can read them.

To show results on a requirement's card, run the tests with our report. The folder `test-results/` must exist, and `uv run pytest` makes it. Node's own report leaves out each test's file:

```
node --test --test-reporter=./tools/req/node-report.mjs --test-reporter-destination=test-results/node.xml "game/**/*.test.ts"
```

In a change that is not built yet, evidence can start with `Planned:` and needs no `@` number.

## States

| State | Meaning |
|---|---|
| Proposed | It, or its newer revision, is not on GitHub's `main` branch |
| Approved, not built | The owner has merged the plan that holds it |
| In force | It is in the main specs on `main` |

## Changing a Requirement

1. Run `impact` on it to see what the change could affect.
2. In an OpenSpec change, edit the text and raise its revision by 1.
3. Its evidence is now **re-opened**. Confirm that the test still proves the new text, change it if not, and update the evidence's `@` number.
4. Links from its direct children are now **suspect**, and everything below them is **upstream suspect**. Review each direct child. If it still holds, include it in the change with only its link's `@` number updated. If it must change, repeat these steps for it.
5. Archive the change, then run `lock`.

Only one active change can edit a requirement at a time, because the second to be archived would undo the first. If the lock file is damaged, for example by a merge conflict, restore it from `main` and run `lock` again.

While a change is in progress, unsettled items are listed and the check passes. In the main specs they fail the check.

To remove a requirement, add its ID to the retired list when the change is archived, not before.

## Rules

The check covers these. `tests/test_req_rules.py::test_each_rule_reports_its_break` breaks each one on purpose.

| Rule | What it asks |
|---|---|
| `readable` | Every file the check depends on is there and can be read. |
| `format` | Every heading and line is in a part the format has, so nothing goes unchecked. |
| `one-shall` | The statement has exactly one SHALL, and no MUST. |
| `no-shall-not` | The statement is positive: it has no SHALL NOT. |
| `banned-term` | The statement has no banned term from the glossary. |
| `number-unit` | Every number, range or list in the statement is followed by its unit or noun. |
| `scenario` | There is at least one scenario, and each has a WHEN and a THEN. |
| `id-format` | The ID is a need's name, then numbers from 1 separated by dots. |
| `id-place` | Needs are in the needs spec, and all other requirements are elsewhere. |
| `id-unique` | No two requirements share an ID, even in different changes. |
| `id-retired` | A retired ID is not used again, and a removed requirement's ID is retired. |
| `id-parent` | The first parent is the one in the ID. A need has no parent. |
| `parent-exists` | Every parent exists. Parents are separated by semicolons. |
| `parent-loop` | No requirement is above itself. |
| `parent-revision` | Each link gives the parent's reviewed revision, no higher than its own. |
| `evidence-method` | The method is known, and its evidence is written in that method's form. |
| `evidence-revision` | Evidence gives the revision it was confirmed at, no higher than now. |
| `test-exists` | A named test is in the repository and not skipped, unless it is planned. |
| `checklist-row` | A named checklist row covers this requirement's revision, has a date that is not in the future, and has a result that starts with Passed. |
| `need-children` | A need has at least one requirement below it. |
| `gap-date` | A gap has a TBR line that starts with a date, and the date has not passed. |
| `criticality` | Criticality is High, Medium or Low. |
| `revision` | Revision is a whole number from 1. |
| `change-target` | A change edits only requirements that exist, by their full heading. |
| `one-change` | Only one active change edits a requirement at a time. |
| `approval` | A change's proposal names each High requirement it adds, revises, lowers or removes. |
| `settled` | The main specs have no suspect link, re-opened evidence or planned evidence. |
| `lock-revision` | The revision rises by exactly 1 when the text changes, and only then. |
| `lock-record` | The recorded revisions match the main specs. |

Some things need a person: whether the requirement is right, whether its tolerance is right, and whether its test really proves it.
