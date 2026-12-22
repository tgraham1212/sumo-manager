"""Checks that a pull request names its ticket (Project.3).

The description is read from the PR_BODY environment variable. Anyone can write one on a
public repository, so it is only ever treated as text, never as part of a command.
"""

import os
import re
import sys

from tools.checks import COMMENT

LINK = re.compile(r"\b(?:closes|part of) #\d+", re.IGNORECASE)
SHARED_WORD = re.compile(LINK.pattern + r"(?:[ \t,;&/+]|\band\b|\balso\b)+#\d+", re.IGNORECASE)


def ticket_finding(body: str | None) -> str | None:
    """What is wrong with the description, or None when it names a ticket."""
    text = COMMENT.sub("", body or "")
    if SHARED_WORD.search(text):
        return (
            "Give each ticket its own word, such as 'Closes #12. Closes #13.' GitHub closes"
            " only the first ticket in 'Closes #12 and #13'."
        )
    if not LINK.search(text):
        return (
            "Name the ticket in the pull request's description: 'Closes #12' if this finishes"
            " it, or 'Part of #12' if more work follows."
        )
    return None


def main() -> int:
    finding = ticket_finding(os.environ.get("PR_BODY"))
    print(finding or "Ticket link check: passed")
    return 1 if finding else 0


if __name__ == "__main__":
    sys.exit(main())
