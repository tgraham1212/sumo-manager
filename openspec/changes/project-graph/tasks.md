# Tasks

Tests are written first and seen to fail. Interfaces are in design.md. Tests build small projects with `tests/req_project.py`, in temporary folders.

**Inputs most likely to be missed; each has a test below:** a folder path with a space in it, as on this PC (2.1); a requirement that is in both the main specs and a change (1.2); a project with no commit yet (2.2); a refresh that is killed partway (2.4); a name shared by a function and a test (3.1).

## 1. Links

- [x] 1.1 Pin `graphifyy==0.9.132` as a development package and add `.graphifyignore`. Write `test_version_matches_the_skill` in `tests/test_graph_refresh.py`. Verify: the test fails, then passes; `uv sync --locked` works.
- [x] 1.2 Write `tests/test_graph_links.py`: `test_every_parent_and_test_is_linked` (2 parents, and 3 tests with 2 in the short form), `test_test_in_another_language_links_to_its_file`, `test_links_join_the_newer_text`, `test_adding_twice_changes_nothing`, `test_removed_parent_loses_its_link` and `test_unmatched_requirement_is_named`. Implement `links.py`. Verify: the tests fail, then pass, and all 27 tests named in this project are linked.

## 2. Refresh and status

- [x] 2.1 Write `test_refresh_equals_a_fresh_build` (the delete and restore scenario, in a folder with a space in its name) and `test_unchanged_files_are_not_rebuilt`. Implement `refresh`. Verify: the tests fail, then pass, and the first also fails when an earlier graph is left in the build folder.
- [x] 2.2 Write `tests/test_graph_status.py`: `test_status` for each state (edited, new and deleted files, an ignored file that changes nothing, a new commit, an edit made during a refresh), `test_failed_refresh_gives_its_reason`, and `test_no_commit_yet`. Implement `state.py`. Verify: the tests fail, then pass.
- [x] 2.3 Write `test_refresh_makes_no_connection` (false keys set, network functions replaced in every process) and `test_ignored_notes_stay_out`. Implement the cleaned environment. Verify: the tests fail, then pass, and the network guard is shown to catch a connection made on purpose.
- [x] 2.4 Write `test_request_during_a_refresh` (3 requests give 1 repeat, and the graph matches the last), `test_killed_refresh_leaves_no_lock` and `test_background_start_ignores_gits_settings`. Implement the lock, marker and `start`. Verify: the tests fail, then pass.

## 3. Tracing

- [x] 3.1 Write `tests/test_graph_trace.py`: `test_need_reaches_code`, `test_code_reaches_its_requirements` (directly, through 1 helper, and beyond 3 calls), `test_shared_name_lists_each_match`, `test_unknown_name_suggests_close_ones`, `test_loop_does_not_hang` and `test_outdated_graph_is_cautioned`. Implement `trace.py` and the commands. Verify: the tests fail, then pass.

## 4. Putting it to work

- [x] 4.1 Add the `hooks` command, which installs a git hook for each of the 4 events. Verify on scratch branches and a scratch worktree, all then deleted: a commit, merge, rebase and branch switch each start a refresh in the right folder. Record "Graph follows git" in the inspection checklist.
- [x] 4.2 Time a commit, merge and branch switch 5 times each with the hook on and off. Verify: the largest difference is 2 s or less. Record "Git does not wait" with the figures.
- [x] 4.3 Update `AGENTS.md`: check `status` and use `trace` before searching or editing, the commands, the `hooks` command, and the corrected Graphify command in the skills table. Describe `tools/` in `README.md`. Verify: a fresh agent, given only the repository, finds which requirements `scan_text` serves without a text search.
- [x] 4.4 Replace each `Planned:` line with its real evidence at `@1`. Verify: the requirements check reports 0 breaks and 0 to settle.
- [x] 4.5 Have a fresh reviewer try to break it, and close every important finding with a test that fails first, in `tests/test_graph_review.py`. Verify: all required checks pass on the pull request.

## Workflow follow-up

- Archive the change in the build pull request, then run `tools.req lock`.
- The owner merges, then runs `uv sync` and `uv run python -m tools.graph hooks` once, or asks an agent to.
- Next change: local wiki (#5).
