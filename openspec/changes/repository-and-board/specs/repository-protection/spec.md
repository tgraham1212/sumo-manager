# Spec Delta

## Purpose

Keeps private information out of the public repository and keeps unreviewed changes off its main branch.

## ADDED Requirements

### Requirement: Project.1 Private information stays out
The repository SHALL contain 0 items of the owner's private information.

**Rationale:** Anything pushed to a public repository can be copied before it is removed.
**Traces to:** Project@1
**Verified by:** Planned: Analysis: every child of this requirement is verified
**Criticality:** High
**Revision:** 1

#### Scenario: The repository is inspected
- **WHEN** the private information checks run on every tracked file and commit
- **THEN** they report 0 findings

### Requirement: Project.1.1 Secrets are blocked
The checks SHALL reject a commit in which the secret scanner finds 1 or more secrets.

**Traces to:** Project.1@1
**Verified by:** Planned: Demonstration: commit an invented key on a scratch branch; result recorded in `openspec/inspection-checklist.md`
**Criticality:** High
**Revision:** 1

#### Scenario: A key is committed by mistake
- **WHEN** a file containing an invented access key is committed
- **THEN** the commit is refused, and the message does not show the key

### Requirement: Project.1.2 Email addresses are blocked
The checks SHALL reject a tracked file that contains an email address outside the allowed no-reply and example addresses.

**Traces to:** Project.1@1
**Verified by:** Planned: Test: `tests/test_private_info.py::test_email_addresses`
**Criticality:** High
**Revision:** 1

#### Scenario: A personal address is in a note
- **WHEN** a tracked file contains a personal email address
- **THEN** the check fails and names the file and line without showing the address

### Requirement: Project.1.3 Personal folder paths are blocked
The checks SHALL reject a tracked file that contains a path to a named user's home folder.

**Rationale:** Tool output often includes these paths, and they name the owner's account.
**Traces to:** Project.1@1
**Verified by:** Planned: Test: `tests/test_private_info.py::test_home_folder_paths`
**Criticality:** High
**Revision:** 1

#### Scenario: Tool output is pasted into a document
- **WHEN** a tracked file contains a Windows, WSL, Git Bash or Linux home folder path with an account name
- **THEN** the check fails and names the file and line without showing the path

### Requirement: Project.1.4 Commits carry a no-reply address
The checks SHALL reject a branch on which a commit's author or committer address is not a GitHub no-reply address.

**Traces to:** Project.1@1
**Verified by:** Planned: Test: `tests/test_private_info.py::test_commit_addresses`
**Criticality:** High
**Revision:** 1

#### Scenario: A commit uses a personal address
- **WHEN** a pull request includes a commit made with a personal email address
- **THEN** the check fails and gives the number of such commits without showing the address

### Requirement: Project.2 Main changes only through checked pull requests
GitHub SHALL accept a change to `main` only from a pull request on which every required check has passed.

**Traces to:** Project@1
**Verified by:** Planned: Demonstration: push directly to `main` as the owner; result recorded in `openspec/inspection-checklist.md`
**Criticality:** Medium
**Revision:** 1

#### Scenario: A direct push
- **WHEN** the owner's account pushes a commit directly to `main`
- **THEN** GitHub refuses the push

#### Scenario: A failing check
- **WHEN** a pull request has a failed required check
- **THEN** GitHub refuses to merge it

### Requirement: Project.2.1 Outside code waits for approval
GitHub SHALL hold the checks on a pull request from an outside contributor until the owner approves the run.

**Rationale:** Anyone can open a pull request on a public repository.
**Traces to:** Project.2@1
**Verified by:** Planned: Inspection: "Outside contributors" in `openspec/inspection-checklist.md`
**Criticality:** Medium
**Revision:** 1

#### Scenario: A stranger opens a pull request
- **WHEN** someone without repository access opens a pull request
- **THEN** no check runs until the owner approves it
