"""Finds each requirement's state and history on GitHub's main branch, through git."""

import re
import subprocess
from functools import cached_property
from pathlib import Path
from typing import NamedTuple

from tools.gitread import as_text, git
from tools.req.lock import fingerprint
from tools.req.model import Requirement
from tools.req.views import View, git_source, main_view, working_view

MAIN = "origin/main"
PULL_REQUEST = re.compile(r"^Merge pull request #(\d+)|\(#(\d+)\)$")
PROPOSED = "Proposed"
APPROVED = "Approved, not built"
IN_FORCE = "In force"
UNKNOWN = "state unknown"


class Event(NamedTuple):
    revision: int
    date: str
    pull_request: int | None


class History:
    """Reads from git only when asked, and only once."""

    def __init__(self, root: Path, main: str = MAIN):
        self.root = root
        self.main = main

    @cached_property
    def _has_main(self) -> bool:
        try:
            git(self.root, "rev-parse", "--verify", "--quiet", f"{self.main}^{{commit}}")
        except subprocess.CalledProcessError:
            return False
        return True

    @cached_property
    def _in_force(self) -> View:
        return main_view(git_source(self.root, self.main))

    @cached_property
    def _approved(self) -> View:
        return working_view(git_source(self.root, self.main))

    def state(self, requirement: Requirement) -> str:
        if not self._has_main:
            return UNKNOWN
        for view, state in ((self._in_force, IN_FORCE), (self._approved, APPROVED)):
            found = view.requirements.get(requirement.id)
            if found is not None and (found.revision, fingerprint(found)) == (
                requirement.revision,
                fingerprint(requirement),
            ):
                return state
        return PROPOSED

    @cached_property
    def events(self) -> dict[str, list[Event]]:
        """When each revision came into force, oldest first."""
        if not self._has_main:
            return {}
        log = git(
            self.root,
            "log",
            "--first-parent",
            "--reverse",
            "--format=%H%x00%cs%x00%s",
            self.main,
            "--",
            "openspec/specs",
        )
        events: dict[str, list[Event]] = {}
        for line in as_text(log).splitlines():
            commit, date, subject = line.split("\0", 2)
            found = PULL_REQUEST.search(subject)
            number = int(found[1] or found[2]) if found else None
            for one in main_view(git_source(self.root, commit)).requirements.values():
                known = events.setdefault(one.id, [])
                if one.revision is not None and one.revision not in (e.revision for e in known):
                    known.append(Event(one.revision, date, number))
        return events
