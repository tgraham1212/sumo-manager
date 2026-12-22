"""Keeps the owner's local wiki current. Run with `uv run python -m tools.wiki <command>`."""

import argparse
import io
import os
import subprocess
import sys
from collections.abc import Sequence
from pathlib import Path

from tools.background import NO_WIKI, control, home_of, is_running, start
from tools.checks import ROOT
from tools.wiki.backup import BackupError
from tools.wiki.backup import connect as connect_backup
from tools.wiki.place import PlaceError, setup, wiki_of
from tools.wiki.update import UpdateError, read_outcome, update


def _arguments(argv: Sequence[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="python -m tools.wiki", description=__doc__)
    parser.add_argument("--project", type=Path, help=argparse.SUPPRESS)
    commands = parser.add_subparsers(dest="command", required=True)
    connect = commands.add_parser("setup", help="connect this repository to a wiki on this PC")
    connect.add_argument("folder", type=Path)
    connect.add_argument("--backup", metavar="OWNER/NAME", help="a private GitHub repository")
    again = commands.add_parser("update", help="update the pages and the backup")
    again.add_argument("--background", action="store_true", help="do not wait for it")
    commands.add_parser("status", help="say where the wiki is, and how the last update went")
    return parser.parse_args(argv)


def _status(root: Path) -> int:
    wiki = wiki_of(root)
    if wiki is None:
        print("This repository has no wiki on this PC.")
        return 0
    print(f"Wiki: {wiki}")
    if is_running(control(root, "project-wiki")):
        print("An update is running.")
    outcome = read_outcome(wiki)
    if outcome is None:
        print("It has not been updated yet. Run `uv run python -m tools.wiki update`.")
        return 1
    commit = (outcome.commit or "nothing yet")[:11]
    print(f"Pages: match {commit[:7] if outcome.commit else commit}, checked {outcome.checked}")
    print(f"Backup: last done {outcome.backed_up or 'never'}")
    for name, problem in (("pages", outcome.pages), ("backup", outcome.backup)):
        if problem:
            print(f"The last update of the {name} failed: {problem}")
    for path, reason in outcome.left_out.items():
        print(f"Left out: {path}: {reason}")
    return 1 if outcome.pages or outcome.backup else 0


def main(argv: Sequence[str] | None = None, root: Path = ROOT) -> int:
    wanted = _arguments(argv)
    root = wanted.project or root
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")  # Windows would use an older encoding for files
    try:
        if wanted.command == "setup":
            setup(root, wanted.folder)
            if wanted.backup and (wiki := wiki_of(root)):
                connect_backup(wiki, wanted.backup)
            print("The wiki is connected. Run `uv run python -m tools.wiki update` to fill it.")
            return 0
        if wanted.command == "update" and wanted.background:
            if not os.environ.get(NO_WIKI):
                start("tools.wiki", "update", home=home_of(root))
            return 0
        if wanted.command == "update" and wiki_of(root) is not None and not update(root):
            print("An update is running, and will run again after it.")
            return 0
        return _status(root)
    except UpdateError:
        return _status(root)
    except (PlaceError, BackupError, OSError, ValueError, subprocess.CalledProcessError) as error:
        print(error, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
