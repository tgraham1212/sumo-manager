"""Every pull request names its ticket (Project.3)."""

import pytest

from tools.checks.pull_request import ticket_finding


@pytest.mark.parametrize(
    "body",
    [
        "Closes #12",
        "closes #12",
        "Part of #12",
        "Some words first.\n\nCloses #12. Closes #13.",
        "Closes #12\nPart of #1",
        "Closes #12, part of #1",
        "Closes #12 and closes #13",
    ],
)
def test_ticket_link(body: str):
    assert ticket_finding(body) is None


@pytest.mark.parametrize(
    "body",
    [
        None,
        "",
        "see #12",
        "Closes the gap",
        "<!-- Closes #12 -->",
        "<!--\nCloses #12\n-->\nWords",
        "Encloses #12",
        "Closes #",
        "<!-- Closes #12",
    ],
)
def test_no_ticket_link(body: str | None):
    finding = ticket_finding(body)
    assert finding is not None
    assert "Closes #12" in finding
    assert "Part of #12" in finding


@pytest.mark.parametrize(
    "body",
    [
        "Closes #12 and #13",
        "Closes #12, #13",
        "Closes #12 & #13",
        "Closes #12, and #13",
        "Closes #12 #13",
        "Closes #12 / #13",
        "Closes #12; #13",
        "Closes #12 and also #13",
    ],
)
def test_each_ticket_needs_its_own_word(body: str):
    finding = ticket_finding(body)
    assert finding is not None
    assert "own word" in finding
