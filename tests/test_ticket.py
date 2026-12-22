"""Tickets for helpers are complete (Project.3.1)."""

import re

from tools.checks import ROOT
from tools.checks.ticket import REQUIRED_SECTIONS, missing_sections


def ticket(**changed: str | None) -> str:
    """A full ticket, with sections changed, or left out when None. Spaces are underscores."""
    parts = []
    for name in REQUIRED_SECTIONS:
        content = changed.get(name.replace(" ", "_"), "Something useful.")
        if content is not None:
            parts.append(f"## {name}\n\n{content}\n")
    return "\n".join(parts)


def test_missing_sections():
    assert missing_sections(ticket()) == []
    assert missing_sections(ticket(Goal=None)) == ["Goal"]
    assert missing_sections(ticket(How_to_check="")) == ["How to check"]
    assert missing_sections(ticket(Files="<!-- which files -->")) == ["Files"]
    assert missing_sections(ticket(Files="<!-- two\nlines -->", Goal=None)) == ["Goal", "Files"]


def test_empty_ticket_misses_every_section():
    assert missing_sections("") == list(REQUIRED_SECTIONS)


def test_none_counts_as_content():
    assert missing_sections(ticket(Open_questions="None")) == []


def test_subheadings_belong_to_their_section():
    assert missing_sections(ticket(Files="### May change\n\n- a.py")) == []
    assert missing_sections(ticket(Files="### May change\n\n### Read first")) == ["Files"]


def test_windows_line_endings():
    assert missing_sections(ticket().replace("\n", "\r\n")) == []


def test_heading_inside_a_code_block_does_not_end_a_section():
    assert missing_sections(ticket(Files="```\n## a comment\n```")) == []


def test_task_template_has_every_section():
    template = (ROOT / ".github" / "ISSUE_TEMPLATE" / "task.md").read_text(encoding="utf-8")
    headings = re.findall(r"^## (.+)$", template, re.MULTILINE)
    assert headings == list(REQUIRED_SECTIONS)
    assert missing_sections(template) == list(REQUIRED_SECTIONS)
