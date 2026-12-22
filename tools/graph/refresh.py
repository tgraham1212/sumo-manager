"""Rebuilds the graph, one refresh at a time, and never sends anything to a service."""

import json
import os
import re
import subprocess
import sys
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path

from tools.checks import ROOT
from tools.graph import GRAPH, OUTPUT
from tools.graph.links import add_links
from tools.graph.state import (
    UNFINISHED,
    Stamp,
    fingerprint,
    is_current,
    lock,
    read_stamp,
    write_stamp,
)
from tools.req.views import disk_source, working_view

MARKER = f"{OUTPUT}/refresh.requested"
TIME_LIMIT = 600  # seconds for each Graphify command, so a stuck one cannot hold the lock
# Graphify uses an AI service when it finds a key or address for one. Git's own settings
# would point it at another repository when a hook starts it.
UNWANTED = re.compile(
    r"^(GIT|GRAPHIFY|AWS|AZURE|OLLAMA|OPENAI|ANTHROPIC|CLAUDE|GEMINI|GOOGLE)_"
    r"|KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|ENDPOINT|_URL|_HOST",
    re.IGNORECASE,
)


class GraphifyError(RuntimeError):
    """Graphify stopped with an error."""


def clean_environment() -> dict[str, str]:
    return {name: value for name, value in os.environ.items() if not UNWANTED.search(name)}


def _graphify(root: Path, *arguments: str) -> None:
    done = subprocess.run(
        [sys.executable, "-m", "graphify", *arguments],
        cwd=root,
        env=clean_environment() | {"PYTHONUTF8": "1"},
        stdin=subprocess.DEVNULL,
        capture_output=True,
        timeout=TIME_LIMIT,
    )
    if done.returncode:
        lines = (done.stderr or done.stdout).decode("utf-8", "replace").strip().splitlines()
        reason = lines[-1] if lines else "no reason given"
        raise GraphifyError(f"graphify {arguments[0]}: {reason}")


def build(root: Path) -> None:
    # Without --force, Graphify keeps entries for things that no longer exist.
    _graphify(root, "update", ".", "--force")
    file = root / GRAPH
    graph = json.loads(file.read_text(encoding="utf-8"))
    add_links(graph, working_view(disk_source(root)))
    file.write_text(json.dumps(graph), encoding="utf-8", newline="\n")
    # Draws the picture again, now with the added links. --no-label avoids an AI service.
    _graphify(root, "cluster-only", ".", "--no-label")


def _refresh_once(root: Path, build: Callable[[Path], None]) -> None:
    files = fingerprint(root)  # before building, so an edit made meanwhile is noticed
    if is_current(root, read_stamp(root), files):
        return
    write_stamp(root, Stamp("", 0, UNFINISHED))
    began = time.monotonic()
    try:
        build(root)
    except Exception as error:
        write_stamp(root, Stamp("", 0, str(error) or type(error).__name__))
        raise
    write_stamp(root, Stamp(files, round(time.monotonic() - began, 1), None))


@contextmanager
def _turn(root: Path) -> Iterator[bool]:
    """The lock, waiting briefly, because asking for the status holds it for a moment."""
    for _ in range(5):
        with lock(root) as is_free:
            if is_free:
                yield True
                return
        time.sleep(0.05)
    yield False


def refresh(root: Path, build: Callable[[Path], None] = build) -> bool:
    """Gives False when a refresh is already running, which will then run again."""
    (root / OUTPUT).mkdir(exist_ok=True)
    marker = root / MARKER
    marker.touch()
    problem: Exception | None = None
    while marker.exists():
        with _turn(root) as is_ours:
            if not is_ours:
                return False
            while marker.exists():
                marker.unlink()
                try:
                    _refresh_once(root, build)
                    problem = None
                except Exception as error:  # a waiting request still gets its turn
                    problem = error
    if problem is not None:
        raise problem
    return True


def start(root: Path) -> None:
    """Refreshes in the background, so that git does not wait."""
    hidden = 0
    if sys.platform == "win32":
        hidden = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP
    subprocess.Popen(
        [sys.executable, "-m", "tools.graph", "refresh", "--folder", str(root)],
        cwd=ROOT,
        env=clean_environment(),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=hidden,
        start_new_session=True,
    )
