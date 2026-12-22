# requirements-traceability Specification

## Purpose
Treats each requirement as an object that software can follow, check and question, so that a change to one shows everything it puts in doubt.

## Requirements

### Requirement: Project.4 Requirements are traceable objects
The project SHALL present each requirement as one object that holds its text, links, evidence, criticality, state and history.

**Traces to:** Project@1
**Verified by:** Test: `tests/test_req_show.py::test_card_has_every_field` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: The owner looks one up
- **WHEN** the owner asks the tool to show Project.1.2
- **THEN** one card gives its id, text, parent, children, evidence and result, criticality, state and history

### Requirement: Project.4.1 Rule breaks are reported
The requirements check SHALL report each break of the requirements standard with the requirement's ID, file and line.

**Rationale:** The rules are listed in `docs/requirements.md`, each with the test that covers it.
**Traces to:** Project.4@1
**Verified by:** Test: `tests/test_req_rules.py::test_each_rule_reports_its_break`, `tests/test_req_review.py::test_missing_test_is_named`, `::test_text_that_is_not_read_is_a_break` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Two promises in one requirement
- **WHEN** a requirement's statement contains SHALL 2 times
- **THEN** the check fails and names the requirement, file and line

#### Scenario: A test that does not exist
- **WHEN** a requirement in the main specs names a test that is not in the repository
- **THEN** the check fails and names the missing test

### Requirement: Project.4.2 Changed parents make links suspect
The requirements tool SHALL mark a link as suspect while the parent's revision is higher than the revision the link was reviewed against.

**Traces to:** Project.4@1
**Verified by:** Test: `tests/test_req_status.py::test_suspect_links` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: An edit three levels up
- **WHEN** a need changes from revision 1 to revision 2, and it has a child, a grandchild and a great-grandchild
- **THEN** the child's link is suspect, and the two below it are marked upstream suspect

#### Scenario: The child still holds
- **WHEN** the child is reviewed and its link is updated to revision 2 of the need
- **THEN** no link in the chain is suspect

### Requirement: Project.4.3 Changed text re-opens evidence
The requirements tool SHALL mark a requirement's evidence as re-opened while its revision is higher than the revision the evidence was confirmed against.

**Rationale:** A test that proved the old wording may not prove the new wording.
**Traces to:** Project.4@1
**Verified by:** Test: `tests/test_req_status.py::test_reopened_evidence`, `::test_need_is_reopened_by_a_suspect_child`, `tests/test_req_show.py::test_card_shows_what_is_in_doubt` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A limit is changed
- **WHEN** a requirement's limit changes, its revision rises to 2, and its evidence still says revision 1
- **THEN** its evidence is shown as re-opened, even though its test passes

#### Scenario: A need's child is suspect
- **WHEN** a direct child's link to a need is suspect
- **THEN** the need's evidence is shown as re-opened

### Requirement: Project.4.4 Impact is listed before an edit
The requirements tool SHALL list every requirement above and below a chosen requirement with the status of each.

**Traces to:** Project.4@1
**Verified by:** Test: `tests/test_req_show.py::test_impact_lists_both_directions` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: Before editing a requirement
- **WHEN** an agent asks for the impact of Project.1
- **THEN** the list shows Project above it and every requirement below it, each with its evidence and link status

### Requirement: Project.4.5 Text changes raise the revision
The requirements check SHALL reject a requirement whose statement or scenarios changed while its revision stayed the same.

**Rationale:** Suspect links depend on the revision, so a silent edit would hide the change from everything below it.
**Traces to:** Project.4@1; Project.4.2@1
**Verified by:** Test: `tests/test_req_lock.py::test_silent_edit_is_rejected`, `::test_spacing_is_ignored`, `tests/test_req_review.py::test_damaged_lock_cannot_hide_an_edit` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A silent edit
- **WHEN** a limit in a requirement changes from 3 s to 5 s and its revision stays at 1
- **THEN** the check fails and asks for revision 2

#### Scenario: Only spacing changes
- **WHEN** a statement is wrapped onto different lines with the same words
- **THEN** the check passes at the same revision

### Requirement: Project.4.6 State follows the main branch
The requirements tool SHALL show a requirement's state as Proposed, Approved but not built, or In force, as recorded on GitHub's main branch.

**Rationale:** The owner approves by merging, so only main can say what is approved.
**Traces to:** Project.4@1
**Verified by:** Test: `tests/test_req_history.py::test_states`, `::test_newer_revision_is_proposed_while_the_older_is_in_force` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: On a branch
- **WHEN** a requirement or its newer revision exists only on a branch
- **THEN** its state is Proposed

#### Scenario: The plan is merged
- **WHEN** a requirement is in an active change on main
- **THEN** its state is Approved but not built

#### Scenario: The change is archived
- **WHEN** a requirement is in the main specs on main
- **THEN** its state is In force

### Requirement: Project.4.7 Test results are shown
The requirements tool SHALL show the result of each test named as evidence from the latest test report.

**Traces to:** Project.4@1
**Verified by:** Test: `tests/test_req_results.py::test_results_reach_the_requirement`, `::test_report_older_than_the_test`, `tests/test_req_export.py::test_export_matches_the_objects` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: One of several cases fails
- **WHEN** a named test has 5 cases and 1 of them fails
- **THEN** the requirement's evidence is shown as failed

#### Scenario: No current result
- **WHEN** the report has no result for a named test, or is older than the test's file
- **THEN** the evidence is shown as not run

### Requirement: Project.4.8 Main specs stay settled
The requirements check SHALL reject main specs that contain a suspect link, re-opened evidence or planned evidence.

**Rationale:** A change may be unsettled while it is being built. Once it is archived, everything it touched has been reviewed.
**Traces to:** Project.4@1
**Verified by:** Test: `tests/test_req_rules.py::test_main_specs_stay_settled` @1
**Criticality:** Medium
**Revision:** 1

#### Scenario: A child was not reviewed
- **WHEN** a change that raised a parent's revision is archived and a child's link still names the old revision
- **THEN** the check fails and names the child

#### Scenario: A change in progress
- **WHEN** the same suspect link is in an active change
- **THEN** the check lists it and passes

### Requirement: Project.4.9 Objects can be read by other tools
The requirements tool SHALL export every requirement and its worked-out fields as one JSON document.

**Rationale:** The project graph and the wiki are built from it.
**Traces to:** Project.4@1
**Verified by:** Test: `tests/test_req_export.py::test_export_matches_the_objects` @1
**Criticality:** Low
**Revision:** 1

#### Scenario: The graph asks for links
- **WHEN** the export runs
- **THEN** each requirement in the document lists its parents, children, evidence, statuses, state and history
