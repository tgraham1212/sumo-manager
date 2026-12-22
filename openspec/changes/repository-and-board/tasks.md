# Tasks

Tests are written first and seen to fail before the code. Interfaces and allowed values are in design.md. After the first push, work is on the branch `repository-and-board`.

**Inputs most likely to be missed; each has a test below:** a staged file whose working copy was cleaned afterwards (2.4), UTF-16 text (2.4), paths with doubled backslashes as in JSON (2.2), binary files (2.4), and "Closes #12 and #13", which GitHub treats as closing only #12 (3.1).

## 1. Repository

- [x] 1.1 Write `.gitignore` (local planning notes in `docs/superpowers/`, `graphify-out/`, `data/`, `CLAUDE.local.md`, `.claude/settings.local.json`, `.claude/worktrees/`, Python caches, `.venv/`) and a short `README.md`. Run `git init -b main` and check that the git address is a no-reply one. Verify: `git status --ignored` lists the planning notes as ignored.
- [x] 1.2 Commit only those two files and create the public repository `sumo-manager` from them. Verify: `gh repo view` shows it as public, with exactly 2 files.
- [x] 1.3 Switch on secret scanning, push protection and approval for all outside contributors; switch off the repository's wiki tab. Verify: read each setting back with `gh api`, and record "Outside contributors" in `openspec/inspection-checklist.md`.

## 2. Private information checks

- [x] 2.1 Create `pyproject.toml` (Python 3.13, pytest, ruff with rules E, F, I, B, UP and S, line length 100) and `tools/checks/__init__.py`. Verify: `uv sync` succeeds and `uv run ruff check` passes.
- [x] 2.2 Write `test_email_addresses` and `test_home_folder_paths` in `tests/test_private_info.py`, building the sample values from parts so the test file passes its own check. Cover each allowed value in design.md, and home folder paths in the forms `C:\Users\<name>`, `C:\\Users\\<name>`, `C:/Users/<name>`, `/c/Users/<name>`, `/mnt/c/Users/<name>` and `/home/<name>`, with an invented account name in place of `<name>`. Assert the exact `Finding(path, line, kind)`. Verify: both fail because `scan_text` does not exist.
- [x] 2.3 Implement `scan_text`. Verify: both tests pass.
- [x] 2.4 Write tests for `scan_index` using a temporary git repository: `test_reads_staged_content` (staged address, working copy cleaned: 1 finding), `test_reads_utf16`, `test_skips_binary` and `test_deleted_file_is_ignored`. Implement `scan_index` and the command. Verify: the tests pass, and command output for a finding does not contain the private value.
- [x] 2.5 Write `test_commit_addresses` (one personal and one no-reply commit: 1 message giving "1 of 2"), then adapt `commit_address_findings` from the Household App. Verify: the test passes.
- [x] 2.6 Add `.pre-commit-config.yaml` with gitleaks, ruff and the private information check, and run `pre-commit install`. Verify: on a scratch branch, commits with an invented key and with an invented home folder path are both refused. Record the key result in the inspection checklist and delete the scratch branch.

## 3. Ticket checks and templates

- [x] 3.1 Write `test_ticket_link` in `tests/test_pull_request.py`: "Closes #12", "closes #12" and "Part of #12" pass; an empty body, `None`, "see #12" and a number inside an HTML comment fail; "Closes #12 and #13" fails with a message to give each ticket its own word. Implement `ticket_finding` and the command, which reads the body from the `PR_BODY` environment variable. Verify: the test passes.
- [x] 3.2 Write `test_missing_sections` in `tests/test_ticket.py`: a full ticket returns `[]`; an absent section, an empty one and one holding only an HTML comment are each reported by name; "None" counts as content. Implement `missing_sections` and the command, which takes a ticket number and reads it with `gh`. Verify: the test passes.
- [x] 3.3 Write the epic, feature, task and bug templates and the pull request template, and switch off blank issues. The task template uses `REQUIRED_SECTIONS` as its headings. Verify: `test_task_template_has_every_section` compares the template with `REQUIRED_SECTIONS` and passes.

## 4. Project rules and skills

- [x] 4.1 Write `openspec/config.yaml` from the approved foundation design. Give the requirement format in full, and say that it is checked by hand until the requirements tool exists. Verify: `openspec instructions tasks --change repository-and-board --json` shows the new context and rules.
- [x] 4.2 Write `AGENTS.md` (workflow, who merges, public repository rules, trusted tickets, when to stop and ask, which skill serves which step), a `CLAUDE.md` that imports it, `openspec/glossary.md` (requirement terms and general banned terms), and `openspec/retired-requirements.md`. Verify: the private information check passes, and every file path they name exists or is marked as coming in a named later change.
- [x] 4.3 Copy the two skills as design.md describes, with `skills-lock.json` recording source, revision and licence for each. Verify: each copied file matches its source, and a new Claude Code session lists both skills.

## 5. GitHub checks and board

- [x] 5.1 Write `.github/workflows/ci.yml` with the three checks in design.md, read-only permissions and full history for the address and secret checks, and pin OpenSpec in `copilot-setup-steps.yml`. The pull request text reaches the check through an environment variable, never inside a shell command. Verify: `openspec validate --all --strict` and every other command in the workflow pass on this PC.
- [x] 5.2 Create the labels in the design's kind and readiness groups. Copy the Household board without cards as a private board named "Sumo Manager", add "In Review", and link it to the repository. Verify: `gh project field-list` shows Backlog, Next, In Progress, In Review and Done in that order, and the board is private.
- [x] 5.3 Create the epic "Project foundation" with 5 sub-tickets: repository and board, requirements, graph, wiki, and game planning. Put all on the board. Verify: the epic shows 5 sub-tickets, and this change's card is In Progress.
- [x] 5.4 Push the branch and open its pull request with "Closes" and this change's ticket number. Verify: all three checks are green.
- [x] 5.5 Protect `main`: pull request required, the three checks required, administrators included, no force pushes, no deletion. Verify: a direct push of an empty commit to `main` is refused; record it in the inspection checklist.
- [x] 5.6 Replace each `Planned` line in this change's requirements with its real evidence at `@1`, and check every requirement by hand against the format rules. Verify: every named test exists and passes, and every named checklist row exists.

## 6. Gaps found in review

- [x] 6.1 Reproduce each gap with a failing test, then close it: commit messages, file names, deleted and renamed files, WSL and dashed folder paths, addresses inside Markdown, a private address on the commit being made, and false alarms on picture names. Verify: `uv run pytest` passes.
- [x] 6.2 Check commit messages for secrets and private information in the hooks and on GitHub, and ignore comments that switch the secret scan off. Verify: a commit whose message holds an invented key is refused.
- [x] 6.3 Tighten the ticket checks for lists such as "Closes #12, and #13" and for placeholder content. Verify: `uv run pytest` passes.

## Workflow follow-up

- Archive the change in the same pull request once the owner has reviewed it.
- The owner merges.
- Next change: requirements.
