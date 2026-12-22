# needs Specification

## Purpose
States the top-level needs of the project. Every other requirement traces to one of them, directly or through its parents.

## Requirements

### Requirement: Project A project the owner can trust and trace
The project SHALL give the owner control over every change from request to merge.

**Rationale:** Agents do much of the work, and the repository is public.
**Verified by:** Children
**Criticality:** High
**Revision:** 1

#### Scenario: A change is requested
- **WHEN** the owner asks for a change
- **THEN** it has a ticket, passes the checks, and reaches `main` only when the owner merges it
