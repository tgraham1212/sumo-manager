# Spec Delta

## ADDED Requirements

### Requirement: Project.1.6 Files with real wrestlers are blocked
The checks SHALL reject a branch on which any commit holds a file marked as holding real wrestlers.

**Rationale:** Real names and data stay on the owner's PC (#35). Everything the game writes about real people carries the mark.
**Traces to:** Project.1@1; Start@1
**Verified by:** Planned: Test: `tests/test_real_people.py::test_marked_file`, `::test_history_of_a_deleted_file`, `::test_every_writer_marks_its_files`
**Criticality:** High
**Revision:** 1

#### Scenario: A page is added by mistake
- **WHEN** a commit adds the career page of a real wrestler under any file name
- **THEN** the commit is refused, and the message gives the file's name and none of its contents

#### Scenario: Added and then deleted
- **WHEN** one commit adds a start file and the next deletes it
- **THEN** the check fails and names the earlier version of the file
