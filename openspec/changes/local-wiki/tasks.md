# Tasks

Tests are written first and seen to fail. Interfaces are in design.md. Tests use temporary folders and `tests/req_project.py`, with a local git repository standing in for GitHub. No test reads or writes the owner's real wiki.

**Inputs most likely to be missed; each has a test below:** a wiki path with a space in it (2.1); no wiki set up, as on GitHub (3.1); a page name already used by the owner's own note (3.2); a note in the wiki with non-English letters in its name (4.1); a backup repository with no commit yet (4.1).

## 1. Shared background work

- [x] 1.1 Run `trace` on the functions to move. Move the lock, marker and background start from `tools/graph` to `tools/background.py`. Verify: every graph test passes without changes to what it expects.

## 2. Setup and pages

- [x] 2.1 Write `tests/test_wiki_setup.py`: `test_folder_in_the_repository_is_refused` (the repository, a folder in it, a worktree, and a link that leads into it), `test_other_settings_are_kept` and `test_every_worktree_finds_the_wiki`. Implement `place.py` and the card style. Verify: the tests fail, then pass.
- [x] 2.2 Write `tests/test_wiki_pages.py`: `test_page_for_each_requirement` (2 parents, children, state, history), `test_approved_change_is_shown_beside_the_text_in_force`, `test_drafts_stay_out`, `test_copy_of_each_document`, `test_links_still_lead_somewhere` (also that every wiki link on every page leads to a page) and `test_a_thousand_requirements` (30 s or less). Implement `pages.py`, and the choice of view in `Project`. Verify: the tests fail, then pass, and `tools.req` prints the same cards as before.

## 3. Update

- [x] 3.1 Write `tests/test_wiki_update.py`: `test_every_page_shows_its_version`, `test_failure_is_shown_on_the_pages`, `test_unchanged_pages_are_not_written`, `test_no_wiki_is_not_an_error` and `test_request_during_an_update`. Implement `update.py` and the commands. Verify: the tests fail, then pass.
- [x] 3.2 Write `test_other_files_are_left_alone` (a note in the generated folder, and one with the name of a page) and `test_removed_requirement_loses_its_page`. Implement the list of made files. Verify: the tests fail, then pass.

## 4. Backup

- [x] 4.1 Write `tests/test_wiki_backup.py`: `test_backup_holds_the_owners_files` (copied back and compared, with generated pages absent), `test_large_file_is_listed`, `test_first_backup` and `test_deleted_note_stays_in_the_history`. Implement `backup.py`. Verify: the tests fail, then pass.
- [x] 4.2 Write `test_only_a_private_repository_is_used` (public, no answer, and not signed in; each sends nothing) and `test_file_with_a_secret_is_left_out` (in a new file and in one that was backed up before, and in each kind of file that gitleaks passes over; the key is also absent from the status and the backup's history). Implement both guards. Verify: the tests fail, then pass, and each fails again when its guard is taken out.

## 5. Putting it to work

- [x] 5.1 Start both updates from the git hooks, and add the session hook. Verify in a scratch clone with a scratch wiki: a commit, merge, rebase, switch and session start each update the pages. Record "Wiki follows the project", and measure "Git does not wait" again (2 s or less).
- [x] 5.2 Update `AGENTS.md` (the commands, and that research and decisions go in the wiki through the plugin, never in this repository) and `README.md`. Verify: a fresh agent, given only the repository, says correctly where a research note and a decision belong.
- [ ] 5.3 Have a fresh reviewer try to break it, and close every important finding with a test that fails first. Verify: all tests and checks pass.
- [ ] 5.4 Create the private repository with Actions off, and the real wiki through the plugin. Run `setup` and `update`. Verify: GitHub reports the repository as private with Actions disabled, the plugin's health check has no findings, and the backup copied to a scratch folder matches the wiki.
- [ ] 5.5 Move in the foundation design and the reference image. Remove the design's local copy only after the two are shown to be identical. Verify: both are in the wiki and in the backup.
- [ ] 5.6 Open the wiki in Obsidian and follow the links from the home page to a note, the table, a requirement, its parent and a document. Verify: each opens, and the card has the layout of the reference image. Record "Wiki is browsable".
- [ ] 5.7 Replace each `Planned:` line with its real evidence at `@1`. Verify: the requirements check reports 0 breaks and 0 to settle.

## Workflow follow-up

- Archive the change in the build pull request, then run `tools.req lock`.
- The owner merges, and looks over the card's appearance in Obsidian.
- Next change: game planning (#6).
