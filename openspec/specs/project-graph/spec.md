# project-graph Specification

## Purpose
Keeps a current graph on the owner's PC that connects needs, requirements, tests and code, so that people and agents can follow any of them to the others.

## Requirements

### Requirement: Project.5 Needs can be followed to code
The project SHALL keep a local graph in which each requirement connects to its parents, its named tests and the code those tests call.

**Traces to:** Project@1; Project.4@1
**Verified by:** Test: `tests/test_graph_trace.py::test_need_reaches_code` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: The owner follows a requirement down
- **WHEN** the owner traces Project.1
- **THEN** the result lists the requirements below it, the tests each one names, and the functions those tests call

### Requirement: Project.5.1 Every requirement link is in the graph
The graph SHALL contain 1 link for each parent and each existing test that a requirement names.

**Rationale:** Graphify links no requirements to each other, and a trial missed 7 of 27 named tests, all in the short form `::name`.
**Traces to:** Project.5@1; Project.4.9@1
**Verified by:** Test: `tests/test_graph_links.py::test_every_parent_and_test_is_linked`, `::test_links_join_the_newer_text`, `tests/test_graph_review.py::test_mention_is_not_proof` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two parents
- **WHEN** a requirement names 2 parents
- **THEN** the graph has a link to it from each of them

#### Scenario: Several tests in one file
- **WHEN** a requirement names 3 tests in one file, 2 of them in the short form
- **THEN** the graph has a link from it to each of the 3

#### Scenario: A requirement is being changed
- **WHEN** an active change holds newer text for a requirement
- **THEN** the links join the newer text, and the older text has none

### Requirement: Project.5.2 Code can be traced to its requirements
The trace command SHALL list every requirement whose named tests reach a chosen function within 3 calls.

**Rationale:** Further calls reach shared helpers that nearly every test uses.
**Traces to:** Project.5@1
**Verified by:** Test: `tests/test_graph_trace.py::test_code_reaches_its_requirements`, `::test_code_beyond_three_calls`, `::test_shared_name_lists_each_match`, `tests/test_graph_review.py::test_reached_without_a_plain_call` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Before editing a function
- **WHEN** an agent traces a function that a test calls through 1 helper
- **THEN** the result lists the requirement that names the test, and every requirement above it

#### Scenario: Several functions share a name
- **WHEN** the chosen name matches more than 1 function
- **THEN** the command lists each match with its file and asks for one of them

### Requirement: Project.5.3 A refresh equals a fresh build
A refreshed graph SHALL have the same nodes and links as a graph built with no earlier graph from the same files.

**Rationale:** In a trial, Graphify's step-by-step update kept 2 entries that no longer existed and missed a link, after files were deleted and restored.
**Traces to:** Project.5@1
**Verified by:** Test: `tests/test_graph_refresh.py::test_refresh_equals_a_fresh_build`, `tests/test_graph_review.py::test_files_that_change_and_change_back` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Files come and go
- **WHEN** a test file is deleted, the graph is refreshed, the file is restored, and the graph is refreshed again
- **THEN** the graph is the same as one built in an empty folder

### Requirement: Project.5.4 The graph follows git
The graph refresh SHALL start after every commit, merge, rebase and branch switch.

**Traces to:** Project.5@1
**Verified by:** Demonstration: "Graph follows git" @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A commit
- **WHEN** a commit adds a requirement
- **THEN** a refresh starts, and the finished graph contains that requirement

#### Scenario: A separate working folder
- **WHEN** a helper commits in its own git worktree
- **THEN** the graph in that folder is refreshed, and the graph in the main folder stays as it was

### Requirement: Project.5.5 The last change wins
The graph refresh SHALL run again when another refresh is requested while it is running.

**Rationale:** A rebase makes several commits within a few seconds, and the graph must end up matching the last one.
**Traces to:** Project.5@1; Project.5.4@1
**Verified by:** Test: `tests/test_graph_refresh.py::test_request_during_a_refresh` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Three commits in a row
- **WHEN** 3 commits are made while the first refresh is running
- **THEN** one more refresh follows it, and the finished graph matches the third commit

### Requirement: Project.5.6 Git does not wait for the graph
The graph refresh SHALL add no more than 2 s to a commit, merge or branch switch on the owner's PC.

**Rationale:** A trial measured 0.6 s. A full refresh takes about 4 s now, and took about 30 s on a trial project with 1,000 files.
**Traces to:** Project.5@1; Project.5.4@1
**Verified by:** Demonstration: "Git does not wait" @1
**Criticality:** Low
**Revision:** 1

#### Scenario: Switching branches
- **WHEN** the owner switches to another branch
- **THEN** git finishes no more than 2 s later than it does with the refresh turned off

### Requirement: Project.5.7 An outdated graph says so
The graph status command SHALL report whether the graph matches the files in its folder.

**Rationale:** An agent that trusts an outdated graph would edit the wrong code.
**Traces to:** Project.5@1
**Verified by:** Test: `tests/test_graph_status.py::test_status`, `::test_edit_during_a_refresh`, `::test_failed_refresh_gives_its_reason`, `tests/test_graph_review.py::test_graph_changed_by_something_else` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Work that is not committed
- **WHEN** a tracked file is edited or a new file is added after the last refresh
- **THEN** the status is out of date

#### Scenario: A refresh fails
- **WHEN** a background refresh stops with an error
- **THEN** the status is failed and gives the reason, until a refresh succeeds

#### Scenario: Nothing has changed
- **WHEN** no file has changed since the last refresh
- **THEN** the status is current

### Requirement: Project.5.8 The graph stays on this PC
The graph refresh SHALL send 0 project files to outside services.

**Rationale:** The project folder also holds private notes that git ignores, and Graphify can send documents to an AI service when it finds a key for one.
**Traces to:** Project.5@1
**Verified by:** Test: `tests/test_graph_refresh.py::test_refresh_makes_no_connection`, `::test_ignored_notes_stay_out`, `tests/test_graph_review.py::test_ignored_notes_stay_out_whatever_graphify_remembers` @1
**Criticality:** High
**Revision:** 1

#### Scenario: An AI key is present
- **WHEN** a refresh runs on a PC that has keys for AI services
- **THEN** it finishes without opening any network connection

#### Scenario: A private note
- **WHEN** the project folder holds a note that git ignores
- **THEN** the finished graph contains nothing from it
