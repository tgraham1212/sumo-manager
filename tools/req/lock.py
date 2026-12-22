"""Records each requirement's revision with a fingerprint of its text.

The record shows when text in the main specs has changed since it was last settled.
"""

import hashlib
import json
from pathlib import Path

from tools.req.model import Requirement
from tools.req.records import Unreadable, read_text
from tools.req.status import order
from tools.req.views import disk_source, main_view

LOCK = "openspec/requirements.lock.json"


def fingerprint(requirement: Requirement) -> str:
    """Changes when the statement or a scenario does. Spacing was already evened out."""
    text = json.dumps([requirement.statement, requirement.scenarios], ensure_ascii=False)
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def read_lock(root: Path) -> dict[str, tuple[int, str]]:
    """Raises Unreadable when it is missing or damaged, since edits could then go unnoticed."""
    text = read_text(root, LOCK)
    try:
        entries = json.loads(text)
        return {
            id: (int(entry["revision"]), str(entry["fingerprint"]))
            for id, entry in entries.items()
        }
    except (AttributeError, KeyError, TypeError, ValueError):
        raise Unreadable(LOCK, "the file is damaged") from None


def write_lock(root: Path) -> None:
    found = main_view(disk_source(root)).requirements
    entries = {
        id: {"revision": found[id].revision, "fingerprint": fingerprint(found[id])}
        for id in sorted(found, key=order)
    }
    text = json.dumps(entries, indent=2, ensure_ascii=False) + "\n"
    (root / LOCK).write_text(text, encoding="utf-8", newline="\n")
