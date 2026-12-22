# local-wiki Specification

## Purpose
Gives the owner one private place on their PC to browse research, decisions and data beside current copies of the project's requirements and documents.

## Requirements

### Requirement: Project.6 Project information is in one place
The project SHALL keep one local wiki that holds the owner's notes and a current copy of each requirement and document.

**Traces to:** Project@1
**Verified by:** Demonstration: "Wiki is browsable" @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: The owner looks something up
- **WHEN** the owner opens the home page in Obsidian
- **THEN** its links lead to the notes, the requirements table and the project documents

### Requirement: Project.6.1 Every requirement has a page
The generated pages SHALL include 1 page for each requirement, with its card and a link to each parent and child.

**Traces to:** Project.6@1; Project.4@1
**Verified by:** Test: `tests/test_wiki_pages.py::test_page_for_each_requirement`, `::test_approved_change_is_shown_beside_the_text_in_force` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two parents
- **WHEN** a requirement names 2 parents
- **THEN** its page links to both, and both of their pages link back

#### Scenario: A change is approved but not built
- **WHEN** a merged plan changes the text of a requirement that is in force
- **THEN** the page shows the text in force, followed by the approved text under its own heading

### Requirement: Project.6.2 Pages show only approved text
The generated pages SHALL take all project text from GitHub's `main` branch.

**Rationale:** A page made from a draft would look the same as an approved one.
**Traces to:** Project.6@1
**Verified by:** Test: `tests/test_wiki_pages.py::test_drafts_stay_out` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Work on a branch
- **WHEN** the pages are updated while a branch with a new requirement is checked out
- **THEN** no page contains that requirement

### Requirement: Project.6.3 Every document has a copy
The generated pages SHALL include a copy of each Markdown document outside folders whose names start with a dot.

**Rationale:** Those folders hold installed skills and GitHub's templates.
**Traces to:** Project.6@1
**Verified by:** Test: `tests/test_wiki_pages.py::test_copy_of_each_document`, `::test_links_still_lead_somewhere` @1
**Criticality:** Low
**Revision:** 1

#### Scenario: A document links to code
- **WHEN** a document has a link to another document and a link to a code file
- **THEN** the first link in its copy opens the other copy, and the second opens the file on GitHub

### Requirement: Project.6.4 The wiki follows the project
The wiki update SHALL start after every commit, merge, rebase, branch switch and agent session start.

**Rationale:** A merge on GitHub's website changes nothing on the PC, so the start of a session catches it.
**Traces to:** Project.6@1
**Verified by:** Demonstration: "Wiki follows the project" @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A merge on GitHub
- **WHEN** the owner merges a pull request on GitHub's website and then starts an agent session
- **THEN** an update starts, and the finished pages show the merged text

### Requirement: Project.6.5 The owner's notes are left alone
The wiki update SHALL change only files that it created.

**Rationale:** Notes have no other copy between backups.
**Traces to:** Project.6@1
**Verified by:** Test: `tests/test_wiki_update.py::test_other_files_are_left_alone`, `::test_removed_requirement_loses_its_page`, `::test_edited_page_is_kept_aside`, `::test_note_in_place_of_a_page_is_left_alone` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A note in the generated folder
- **WHEN** the owner puts a note in the generated folder and a requirement is then removed
- **THEN** the update removes that requirement's page and leaves the note as it was

### Requirement: Project.6.6 Pages show how current they are
Every generated page SHALL show the result of the last wiki update and the commit that the pages match.

**Rationale:** A page that stopped updating would otherwise look current.
**Traces to:** Project.6@1; Project.6.4@1
**Verified by:** Test: `tests/test_wiki_update.py::test_every_page_shows_its_version`, `::test_failure_is_shown_on_the_pages` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: GitHub cannot be reached
- **WHEN** an update cannot reach GitHub
- **THEN** every page shows the reason, the time, and the commit it still matches

### Requirement: Project.6.7 The owner's files are backed up
The wiki update SHALL send each new or changed note, source and data file of 50 MB or less that passes the secret scan to the backup.

**Rationale:** GitHub refuses files over 100 MB. Generated pages can be made again.
**Traces to:** Project.6@1
**Verified by:** Test: `tests/test_wiki_backup.py::test_backup_holds_the_owners_files`, `::test_large_file_is_listed`, `::test_long_and_unusual_names`, `::test_names_that_git_cannot_hold_are_listed` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A lost PC
- **WHEN** the backup is copied to an empty folder
- **THEN** every note, source and data file that was sent is there and matches the original

#### Scenario: A large file
- **WHEN** the wiki holds a file of 60 MB
- **THEN** the other files are backed up, and the status names the large one

### Requirement: Project.6.8 The backup is private
The wiki backup SHALL send files only to a repository that GitHub reports as private at that time.

**Rationale:** The notes hold the owner's private information.
**Traces to:** Project.6@1; Project.1@1
**Verified by:** Test: `tests/test_wiki_backup.py::test_only_a_private_repository_is_used`, `::test_repository_made_public_during_the_scan` @1
**Criticality:** High
**Revision:** 1

#### Scenario: The repository was made public
- **WHEN** GitHub reports the backup repository as public
- **THEN** nothing is sent, and the status gives the reason

#### Scenario: GitHub does not answer
- **WHEN** GitHub does not say whether the repository is private
- **THEN** nothing is sent, and the status gives the reason

### Requirement: Project.6.9 Secrets stay out of the backup
The wiki backup SHALL leave out each file version in which the secret scanner finds 1 or more secrets.

**Traces to:** Project.6@1; Project.1@1
**Verified by:** Test: `tests/test_wiki_backup.py::test_file_with_a_secret_is_left_out`, `::test_secret_in_any_kind_of_file`, `::test_file_that_cannot_be_read_is_not_taken_for_clean` @1
**Criticality:** High
**Revision:** 1

#### Scenario: A key in a note
- **WHEN** 1 of 3 changed notes contains an access key
- **THEN** the other 2 are backed up, and the status names the third without showing the key

### Requirement: Project.6.10 The wiki is outside the repository
The wiki setup SHALL accept only a folder outside every working folder of this repository.

**Rationale:** A git command could publish or delete notes kept inside one.
**Traces to:** Project.6@1; Project.1@1
**Verified by:** Test: `tests/test_wiki_setup.py::test_folder_in_the_repository_is_refused` @1
**Criticality:** High
**Revision:** 1

#### Scenario: A folder inside the repository
- **WHEN** setup is given a folder inside the repository or one of its worktrees
- **THEN** it refuses, gives the reason and changes nothing
