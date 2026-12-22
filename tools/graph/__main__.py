"""Follows needs to code and back. Run with `uv run python -m tools.graph <command>`."""

import argparse
import io
import json
import sys
from collections.abc import Sequence
from pathlib import Path

from tools.checks import ROOT
from tools.graph import GRAPH
from tools.graph.hooks import HookError, install
from tools.graph.index import requirement_id
from tools.graph.refresh import refresh, start
from tools.graph.state import status
from tools.graph.trace import REACH, Step, close_names, down, find, full_name, up

LIMITS = (
    "Only tests that a requirement names are listed. Code that is run without a plain call,\n"
    "such as a property or a setup method, may be missed."
)


def _arguments(argv: Sequence[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="python -m tools.graph", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    trace = commands.add_parser("trace", help="follow a requirement down, or a function up")
    trace.add_argument("name", help="Project.1, scan_text, or path/to/file.py::name")
    commands.add_parser("status", help="say whether the graph matches the files")
    again = commands.add_parser("refresh", help="rebuild the graph if files have changed")
    again.add_argument("--background", action="store_true", help="do not wait for it")
    again.add_argument("--folder", type=Path, help=argparse.SUPPRESS)
    commands.add_parser("hooks", help="refresh after every commit, merge, rebase and switch")
    return parser.parse_args(argv)


def _table(steps: list[Step]) -> str:
    rows = [("  " * step.depth + step.label, step.where) for step in steps]
    width = max((len(text) for text, where in rows if where), default=0)
    return "\n".join(f"{text:<{width}}  {where}".rstrip() for text, where in rows)


def _trace(root: Path, name: str) -> int:
    state, sentence = status(root)
    if not (root / GRAPH).exists():
        print(f"There is no graph yet. {sentence}", file=sys.stderr)
        return 2
    if state != "current":
        print(f"Caution, the graph is {state}. {sentence}\n", file=sys.stderr)
    try:
        graph = json.loads((root / GRAPH).read_text(encoding="utf-8"))
        found = find(graph, name)
    except (KeyError, TypeError, ValueError):
        print("The graph file is damaged. A refresh replaces it.", file=sys.stderr)
        return 2
    if not found:
        close = close_names(graph, name)
        hint = f" Did you mean {', '.join(close)}?" if close else ""
        print(f"The graph has nothing called '{name}'.{hint}", file=sys.stderr)
        return 2
    if len(found) > 1:
        print(f"Several things are called '{name}'. Choose one:", file=sys.stderr)
        print(*sorted(f"  {full_name(graph, one)}" for one in found), sep="\n", file=sys.stderr)
        return 2
    (node,) = found
    if requirement_id(node):
        print(_table(down(graph, node["id"])))
        return 0
    steps = up(graph, node["id"])
    if steps:
        print(_table(steps))
    else:
        print(f"No requirement was found with a test that reaches '{name}' within {REACH} calls.")
    print(f"\n{LIMITS}")
    return 0


def main(argv: Sequence[str] | None = None, root: Path = ROOT) -> int:
    wanted = _arguments(argv)
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")  # Windows would use an older encoding for files
    if wanted.command == "trace":
        return _trace(root, wanted.name)
    if wanted.command == "status":
        state, sentence = status(root)
        print(f"The graph is {state}. {sentence}")
        return 0 if state == "current" else 1
    if wanted.command == "hooks":
        try:
            print(f"Installed: {', '.join(hook.name for hook in install(root))}")
        except HookError as error:
            print(error, file=sys.stderr)
            return 1
        return 0
    root = wanted.folder or root
    if wanted.background:
        start(root)
        return 0
    try:
        is_done = refresh(root)
    except Exception as error:  # the reason is also kept for `status`
        print(f"The refresh failed: {error}", file=sys.stderr)
        return 1
    print(status(root)[1] if is_done else "A refresh is running, and will run again after it.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
