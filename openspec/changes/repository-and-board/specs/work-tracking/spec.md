# Spec Delta

## Purpose

Links every piece of work to a ticket and makes tickets complete enough for a helper agent to finish without asking for more context.

## ADDED Requirements

### Requirement: Project.3 Work is traceable to a ticket
The project SHALL link every pull request to at least 1 ticket.

**Traces to:** Project@1
**Verified by:** Planned: Test: `tests/test_pull_request.py::test_ticket_link`
**Criticality:** Medium
**Revision:** 1

#### Scenario: A pull request names its ticket
- **WHEN** a pull request's description contains "Closes #12" or "Part of #12"
- **THEN** the ticket check passes

#### Scenario: A pull request has no ticket
- **WHEN** a pull request's description names no ticket in either form
- **THEN** the ticket check fails and shows the accepted wording

### Requirement: Project.3.1 Helper tickets are complete
The ticket check SHALL report each required section that is missing or empty in a ticket meant for a helper.

**Rationale:** In an earlier project, helpers needed more than the ticket gave them.
**Traces to:** Project.3@1
**Verified by:** Planned: Test: `tests/test_ticket.py::test_missing_sections`
**Criticality:** Medium
**Revision:** 1

#### Scenario: A section is left empty
- **WHEN** the check runs on a ticket whose "How to check" section has no content
- **THEN** it reports "How to check", and the ticket is not labelled `ready for helper`
