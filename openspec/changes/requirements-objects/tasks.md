# Tasks

Tests are written first and seen to fail. Interfaces and rules are in design.md. Test projects are built in temporary folders by a shared helper, `tests/req_project.py`, so no test depends on this project's own requirements, except 5.4.

**Inputs most likely to be missed; each has a test below:** Windows line endings (1.1), headings and fields inside a code block (1.1), a requirement with two parents where only the second changed (2.1), a parent removed by the same change that edits its child (1.2), and a test name that is the start of a longer one (4.1).

## 1. Reading requirements

- [x] 1.1 Write `tests/test_req_model.py`: every field of a full requirement is read; several tests in one Verified by line, including the short form `::name`; `Planned:`; two parents; Windows line endings; a heading and a field inside a code block are ignored; line numbers are right. Implement `parse_spec`. Verify: the tests fail, then pass.
- [x] 1.2 Write tests for `parse_delta` and `tests/test_req_views.py`: added, modified, removed and renamed requirements; renamed and modified together; a parent removed in the same change; archived changes are ignored; two changes adding one ID appear in `duplicates`; `git_source` reads a revision without changing the working folder. Implement `parse_delta` and `views.py`. Verify: the tests fail, then pass.

## 2. What a change puts in doubt

- [x] 2.1 Write `test_suspect_links` (the three-level scenario, before and after review), `test_second_parent_changes` and `test_loop_does_not_hang` in `tests/test_req_status.py`. Implement the family and suspect functions. Verify: the tests fail, then pass.
- [x] 2.2 Write `test_reopened_evidence` (both scenarios of Project.4.3). Implement `is_reopened`. Verify: the test fails, then passes.

## 3. Rules and the lock

- [x] 3.1 Write `test_each_rule_reports_its_break` in `tests/test_req_rules.py`: one case for each rule in design.md's table except Lock, each starting from a valid project with one thing broken, and asserting the rule's name, ID, path and line. Add `test_valid_project_has_no_breaks`, and `test_every_rule_has_a_case`, which compares the cases with the rules in the code. Implement `rules.py`. Verify: the tests fail, then pass.
- [x] 3.2 Write `test_main_specs_stay_settled` (blocking in the main view, listed only in a change view). Implement it. Verify: the test fails, then passes.
- [x] 3.3 Write `tests/test_req_lock.py`: `test_silent_edit_is_rejected`, `test_spacing_is_ignored`, `test_revision_raised_without_a_change`, `test_revision_skips_a_number`, `test_lock_refuses_while_a_rule_is_broken` and `test_removed_requirement_must_be_retired`. Implement `lock.py` and the Lock rule. Verify: the tests fail, then pass.
- [x] 3.4 Write `docs/requirements.md`: the format, a worked example, the states, how to change a requirement step by step, and every rule with its test. Verify: `test_document_lists_every_rule` compares it with the code, and `test_worked_example_is_valid` runs the example through the check.

## 4. Results and history

- [x] 4.1 Write `tests/test_req_results.py`: `test_results_reach_the_requirement` (5 cases, 1 failed), a skipped test, an absent test, a report older than its test file, `test_a` beside `test_a_longer`, several reports, and no reports at all. Implement `results.py`, and make pytest write `test-results/pytest.xml`, ignored by git. Verify: the tests fail, then pass, and `uv run pytest` creates the file.
- [x] 4.2 Write `tests/test_req_history.py` using a temporary repository with merge commits: `test_states` (all three scenarios, plus a newer revision proposed on a branch while the older one is in force), `test_events_name_the_pull_request`, and `test_no_main_branch` ("state unknown"). Implement `history.py`. Verify: the tests fail, then pass.

## 5. Commands

- [x] 5.1 Write `tests/test_req_show.py`: `test_card_has_every_field` (the row order in proposal.md), `test_long_text_wraps`, `test_no_color_when_not_a_terminal`, `test_unknown_id_suggests_close_ones`, and `test_impact_lists_both_directions`. Implement `cards.py` and the `show` and `impact` commands. Verify: the tests fail, then pass.
- [x] 5.2 Write tests for `list` with the filters `--state`, `--criticality`, `--need`, `--method` and `--doubt` (suspect or re-opened), alone and combined, then implement it. Verify: the tests fail, then pass.
- [x] 5.3 Write `test_export_matches_the_objects` in `tests/test_req_export.py`, and one that two runs give identical text. Implement `export`, which prints to the screen or to a named file. Verify: the tests fail, then pass.
- [x] 5.4 Run the check on this project, fix any field it reports as design.md's migration plan describes, and write the first lock. Add `test_this_project_passes`. Verify: `uv run python -m tools.req check` reports 0 breaks, and `show Project.1.2` matches the card in proposal.md.

## 6. Putting it to work

- [x] 6.1 Add the check as a commit hook and as a step in the `Checks` job. Replace the hand-check wording in `openspec/config.yaml` and add the commands to `AGENTS.md`, including `impact` before editing a requirement and `lock` after an archive. Verify: on a scratch branch, a commit that silently edits a requirement is refused.
- [x] 6.2 Demonstrate the whole cycle on a scratch branch that is then deleted: raise the revision of Project.1 in a trial change, see its children become suspect and the check still pass, archive without reviewing them and see the check fail, then review them and see it pass. Verify: record the results on ticket #3.
- [x] 6.3 Replace each `Planned:` line in this change with its real evidence at `@1`. Verify: the check reports 0 breaks and lists no planned evidence.
- [ ] 6.4 Have a fresh reviewer try to break the tool, and close every important finding with a test that fails first. Verify: all required checks pass on the pull request.

## Workflow follow-up

- Archive the change in the build pull request, then run `lock`.
- The owner merges.
- Next change: project graph (#4).
