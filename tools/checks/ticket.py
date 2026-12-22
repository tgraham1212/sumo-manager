"""Checks that a ticket holds everything a helper needs (Project.3.1).

Run it before labelling a ticket `ready for helper`:
    uv run python -m tools.checks.ticket 12
"""

import re
import subprocess
import sys

from tools.checks import COMMENT

REQUIRED_SECTIONS: tuple[str, ...] = (
    "Goal",
    "Requirements",
    "Background and decisions",
    "Files",
    "Project rules",
    "How to check",
    "Done means",
    "Not included",
    "Open questions",
)
PLACEHOLDER = re.compile(r"[\W_]*(?:tbd|todo)?[\W_]*", re.IGNORECASE)


def missing_sections(body: str) -> list[str]:
    """The required sections that are absent or have no content, in order."""
    filled: set[str] = set()
    section = ""
    in_code = False
    for line in COMMENT.sub("", body).splitlines():
        text = line.strip()
        if text.startswith("```") and "```" not in text[3:]:
            in_code = not in_code
        elif not in_code and text.startswith("## "):
            section = text.removeprefix("## ").strip()
        elif not PLACEHOLDER.fullmatch(text) and (in_code or not text.startswith("#")):
            filled.add(section)
    return [name for name in REQUIRED_SECTIONS if name not in filled]


def main(arguments: list[str]) -> int:
    if len(arguments) != 1 or not arguments[0].isdecimal():
        print("Usage: uv run python -m tools.checks.ticket TICKET_NUMBER")
        return 2
    done = subprocess.run(
        ["gh", "issue", "view", arguments[0], "--json", "body", "--jq", ".body"],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    if done.returncode:
        print(done.stderr.strip())
        return 2
    missing = missing_sections(done.stdout)
    for name in missing:
        print(f"Missing or empty: {name}")
    if not missing:
        print("Ticket check: every section has content")
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
