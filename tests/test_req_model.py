"""Requirements and changes are read from their documents."""

import pytest

from tests.req_project import requirement
from tools.req.model import Evidence, Link, Scenario, parse_delta, parse_spec

SPEC = """# bouts Specification

## Purpose
Something SHALL not count here.

## Requirements

### Requirement: Bouts.1.2 Same seed, same result
The bout engine SHALL return the same result
for the same seed.

**Rationale:** A reported bug can be
replayed exactly.
**Traces to:** Bouts.1@2; Saves.3@1
**Verified by:** Test: `tests/test_bout.py::test_a`, `::test_b`, `tests/test_c.py::test_c` @3
**Criticality:** High
**Revision:** 3
**TBR:** 2027-01-31: settle the seed

#### Scenario: Replay
- **WHEN** a bout is run twice
- **THEN** both match

#### Scenario: Another
- **WHEN** x
- **THEN** y

### Requirement: Bouts.1.3 Next
It SHALL work.
"""


def read(text: str):
    return parse_spec(text, "bouts", "openspec/specs/bouts/spec.md")


@pytest.mark.parametrize("ending", ["\n", "\r\n"])
def test_every_field_is_read(ending: str):
    first, second = read(SPEC.replace("\n", ending))
    assert first.id == "Bouts.1.2"
    assert first.title == "Same seed, same result"
    assert first.statement == "The bout engine SHALL return the same result for the same seed."
    assert first.rationale == "A reported bug can be replayed exactly."
    assert first.links == (Link("Bouts.1", 2), Link("Saves.3", 1))
    assert first.evidence is not None
    assert first.evidence.method == "Test"
    assert first.evidence.tests == (
        "tests/test_bout.py::test_a",
        "tests/test_bout.py::test_b",
        "tests/test_c.py::test_c",
    )
    assert first.evidence.confirmed == 3
    assert not first.evidence.planned
    assert (first.criticality, first.revision) == ("High", 3)
    assert first.tbr == "2027-01-31: settle the seed"
    assert first.scenarios == (
        Scenario("Replay", "- **WHEN** a bout is run twice - **THEN** both match"),
        Scenario("Another", "- **WHEN** x - **THEN** y"),
    )
    assert (first.capability, first.path) == ("bouts", "openspec/specs/bouts/spec.md")
    assert (first.line, second.line) == (8, 28)
    assert first.change is None
    assert second.evidence is None
    assert second.revision is None


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Children", Evidence("Children", "", (), None, None, False)),
        (
            "Planned: Test: `tests/a.py::b`",
            Evidence("Test", "`tests/a.py::b`", ("tests/a.py::b",), None, None, True),
        ),
        (
            'Inspection: "A row" in `openspec/inspection-checklist.md` @2',
            Evidence(
                "Inspection",
                '"A row" in `openspec/inspection-checklist.md`',
                (),
                "A row",
                2,
                False,
            ),
        ),
        (
            "Gap: a test of the clock",
            Evidence("Gap", "a test of the clock", (), None, None, False),
        ),
    ],
)
def test_evidence(text: str, expected: Evidence):
    assert read(requirement("Bouts.1", "Bouts@1", verified=text))[0].evidence == expected


def test_link_without_a_revision():
    assert read(requirement("Bouts.1", "Bouts"))[0].links == (Link("Bouts", None),)


def test_code_blocks_are_only_text():
    block = "```markdown\n### Requirement: Bouts.9 Example\n**Revision:** 9\n## Heading\n```"
    found = read(requirement("Bouts.1", "Bouts@1", statement=f"It SHALL work.\n{block}"))
    assert [one.id for one in found] == ["Bouts.1"]
    assert found[0].revision == 1
    assert "Bouts.9" in found[0].statement


def test_delta():
    text = "\n".join(
        [
            "# Spec Delta",
            "## Purpose",
            "Words.",
            "## ADDED Requirements",
            requirement("Bouts.2", "Bouts@1"),
            "## MODIFIED Requirements",
            requirement("Bouts.1", "Bouts@2"),
            "## REMOVED Requirements",
            "### Requirement: Bouts.3 Old",
            "**Reason**: Gone",
            "## RENAMED Requirements",
            "- FROM: `### Requirement: Bouts.4 Old name`",
            "- TO: `### Requirement: Bouts.4 New name`",
        ]
    )
    delta = parse_delta(text, "bouts", "a/spec.md", "trial")
    assert [one.id for one in delta.added] == ["Bouts.2"]
    assert [one.id for one in delta.modified] == ["Bouts.1"]
    assert delta.added[0].change == "trial"
    assert delta.removed == ("Bouts.3 Old",)
    assert delta.renamed == (("Bouts.4 Old name", "Bouts.4 New name"),)
