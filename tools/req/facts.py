"""Brings together everything known about each requirement, for people and other tools."""

from dataclasses import dataclass
from functools import cached_property
from pathlib import Path

from tools.req import records, status
from tools.req.history import MAIN, Event, History
from tools.req.model import Requirement
from tools.req.results import Result, read_results
from tools.req.views import View, disk_source, working_view


@dataclass(frozen=True)
class Facts:
    requirement: Requirement
    children: tuple[str, ...]
    children_to_review: tuple[str, ...]
    suspect_parents: tuple[str, ...]
    is_upstream_suspect: bool
    is_reopened: bool
    results: tuple[Result, ...]  # one for each named test
    checked: str | None  # the date its checklist row passed
    state: str
    events: tuple[Event, ...]  # oldest first

    @property
    def result(self) -> Result:
        """All its tests as one: any failure fails, and all must have run to pass."""
        if "fail" in self.results:
            return "fail"
        return "pass" if self.results and "not run" not in self.results else "not run"


class Project:
    """Reads the project once, and works out facts when asked.

    The files can be a copy of another version. History always comes from the repository.
    """

    def __init__(
        self,
        root: Path,
        *,
        files: Path | None = None,
        view: View | None = None,
        main: str = MAIN,
    ):
        self.root = root if files is None else files
        self.view: View = view or working_view(disk_source(self.root))
        self.ids = sorted(self.view.requirements, key=status.order)
        self._history = History(root, main)

    @cached_property
    def _results(self) -> dict[str, Result]:
        return read_results(self.root)

    @cached_property
    def _rows(self) -> dict[str, records.Row]:
        return records.checklist(self.root)

    def facts(self, id: str) -> Facts:
        one = self.view.requirements[id]
        children = status.children(self.view, id)
        tests = one.evidence.tests if one.evidence else ()
        row = self._rows.get(one.evidence.row or "") if one.evidence else None
        return Facts(
            requirement=one,
            children=tuple(child.id for child in children),
            children_to_review=tuple(
                child.id for child in children if id in status.suspect_parents(self.view, child.id)
            ),
            suspect_parents=tuple(status.suspect_parents(self.view, id)),
            is_upstream_suspect=status.is_upstream_suspect(self.view, id),
            is_reopened=status.is_reopened(self.view, id),
            results=tuple(self._results.get(test, "not run") for test in tests),
            checked=str(row.checked) if row and row.passed and row.checked else None,
            state=self._history.state(one),
            events=tuple(self._history.events.get(id, ())),
        )
