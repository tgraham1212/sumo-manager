"""Records each requirement's revision with a fingerprint of its text.

The record shows when text in the main specs has changed since it was last settled.
"""

import hashlib
import json
from pathlib import Path

from tools.req.model import Requirement
from tools.req.status import order
from tools.req.views import disk_source, main_view

LOCK = "openspec/requirements.lock.json"


def fingerprint(requirement: Requirement) -> str:
    """Changes when the statement or a scenario does. Spacing was already evened out."""
    text = json.dumps([requirement.statement, requirement.scenarios], ensure_ascii=False)
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def read_lock(root: Path) -> dict[str, tuple[int, str]]:
    """Raises ValueError when the file is damaged. Empty when there is none yet."""
    file = root / LOCK
    if not file.exists():
        return {}
    try:
        entries = json.loads(file.read_text(encoding="utf-8"))
        return {
            id: (int(entry["revision"]), str(entry["fingerprint"]))
            for id, entry in entries.items()
        }
    except (AttributeError, KeyError, TypeError) as error:
        raise ValueError("not a requirements lock") from error


def write_lock(root: Path) -> None:
    found = main_view(disk_source(root)).requirements
    entries = {
        id: {"revision": found[id].revision, "fingerprint": fingerprint(found[id])}
        for id in sorted(found, key=order)
    }
    text = json.dumps(entries, indent=2, ensure_ascii=False) + "\n"
    (root / LOCK).write_text(text, encoding="utf-8", newline="\n")
