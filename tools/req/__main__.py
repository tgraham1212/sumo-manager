"""Shows, lists and checks requirements. Run with `uv run python -m tools.req <command>`."""

import argparse
import difflib
import io
import sys
from collections.abc import Sequence
from datetime import date
from pathlib import Path

from tools.checks import ROOT
from tools.req import cards, history, rules
from tools.req.export import export
from tools.req.facts import Project
from tools.req.lock import LOCK, read_lock
from tools.req.records import Unreadable

STATES = {
    "proposed": history.PROPOSED,
    "approved": history.APPROVED,
    "in-force": history.IN_FORCE,
    "unknown": history.UNKNOWN,
}


def _arguments(argv: Sequence[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="python -m tools.req", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name, purpose in {
        "show": "show one requirement as a card",
        "impact": "show everything above and below one, before editing it",
    }.items():
        commands.add_parser(name, help=purpose).add_argument("id")
    wanted = commands.add_parser("list", help="list requirements")
    wanted.add_argument("--state", type=str.lower, choices=STATES)
    levels = ("High", "Medium", "Low")
    wanted.add_argument("--criticality", type=str.capitalize, choices=levels)
    wanted.add_argument("--need", help="the need's name, such as Project")
    methods = sorted({*rules.METHODS, "Children"})
    wanted.add_argument("--method", type=str.capitalize, choices=methods)
    wanted.add_argument("--doubt", action="store_true", help="suspect links or re-opened evidence")
    commands.add_parser("check", help="check every rule")
    commands.add_parser("lock", help="record revisions after a change is archived")
    exported = commands.add_parser("export", help="write every requirement as JSON")
    exported.add_argument("file", nargs="?", type=Path, help="print it when left out")
    return parser.parse_args(argv)


def _is_known(project: Project, id: str) -> bool:
    if id in project.view.requirements:
        return True
    names = {known.lower(): known for known in reversed(project.ids)}
    close = [names[name] for name in difflib.get_close_matches(id.lower(), names)]
    hint = f" Did you mean {', '.join(close)}?" if close else ""
    print(f"There is no requirement '{id}'.{hint}", file=sys.stderr)
    return False


def _list(project: Project, wanted: argparse.Namespace) -> int:
    if wanted.need and not _is_known(project, wanted.need):
        return 2
    found = []
    for facts in map(project.facts, project.ids):
        one = facts.requirement
        method = one.evidence.method if one.evidence else ""
        if (
            wanted.state in (None, *(key for key, state in STATES.items() if state == facts.state))
            and wanted.criticality in (None, one.criticality)
            and wanted.need in (None, one.id.split(".")[0])
            and wanted.method in (None, method)
            and (not wanted.doubt or facts.suspect_parents or facts.is_reopened)
        ):
            found.append(facts)
    print(cards.listing(found), end="")
    return 0


def _check(root: Path) -> int:
    found = rules.check(root, date.today())
    blocking = [one for one in found if one.blocking]
    waiting = [one for one in found if not one.blocking]
    if waiting:
        print("To settle before the change is archived:")
        print(*waiting, sep="\n", end="\n\n")
    if blocking:
        print(*blocking, sep="\n", end="\n\n")
    count = len(blocking)
    print(f"Requirements check: {count} break{'' if count == 1 else 's'}, {len(waiting)} to settle")
    return 1 if blocking else 0


def _lock(root: Path) -> int:
    if in_the_way := rules.lock(root, date.today()):
        print("Nothing was recorded. Fix these first:", *in_the_way, sep="\n")
        return 1
    print(f"Recorded {len(read_lock(root))} requirements in {LOCK}")
    return 0


def main(argv: Sequence[str] | None = None, root: Path = ROOT) -> int:
    wanted = _arguments(argv)
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")  # Windows would use an older encoding for files
    try:
        return _run(wanted, root)
    except (Unreadable, OSError) as error:
        print(error, file=sys.stderr)
        return 2


def _run(wanted: argparse.Namespace, root: Path) -> int:
    if wanted.command == "check":
        return _check(root)
    if wanted.command == "lock":
        return _lock(root)
    project = Project(root)
    for fault in project.view.faults:
        print(f"Caution, {fault.id} may be shown wrongly: {fault.message}", file=sys.stderr)
    if wanted.command == "list":
        return _list(project, wanted)
    if wanted.command == "export":
        text = export(project)
        if wanted.file:
            wanted.file.write_text(text, encoding="utf-8", newline="\n")
        else:
            print(text, end="")
        return 0
    if not _is_known(project, wanted.id):
        return 2
    if wanted.command == "show":
        print(cards.card(project, wanted.id, cards.use_color(sys.stdout)), end="")
    else:
        print(cards.impact(project, wanted.id), end="")
    return 0


if __name__ == "__main__":
    sys.exit(main())
