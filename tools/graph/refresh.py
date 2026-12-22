"""Rebuilds the graph, one refresh at a time, and never sends anything to a service."""

import json
import os
import re
import signal
import stat
import subprocess
import sys
import tempfile
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path

from tools.checks import ROOT
from tools.graph import GRAPH, OUTPUT
from tools.graph.links import add_links
from tools.graph.state import (
    Stamp,
    control,
    fingerprint,
    graph_fingerprint,
    is_current,
    lock,
    read_stamp,
    snapshot,
    write_stamp,
)
from tools.req.views import disk_source, working_view

COMMAND = [sys.executable, "-m", "graphify"]
TIME_LIMIT = 600  # seconds for each Graphify command, so a stuck one cannot hold the lock
TRIES = 3  # builds in a row, when files keep changing meanwhile
# Graphify uses an AI service when it finds a key or address for one. Git's own settings
# would point it at another repository when a hook starts it.
UNWANTED = re.compile(
    r"^(GIT|GRAPHIFY|AWS|AZURE|OLLAMA|OPENAI|ANTHROPIC|CLAUDE|GEMINI|GOOGLE)_"
    r"|KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|ENDPOINT|_URL|_HOST",
    re.IGNORECASE,
)


class GraphifyError(RuntimeError):
    """Graphify stopped with an error, or did not stop."""


def clean_environment() -> dict[str, str]:
    return {name: value for name, value in os.environ.items() if not UNWANTED.search(name)}


def _stop(process: subprocess.Popen[bytes]) -> None:
    """Stops a program we started, and its worker processes."""
    if sys.platform == "win32":
        command = ["taskkill", "/T", "/F", "/PID", str(process.pid)]
        subprocess.run(command, capture_output=True)
    else:
        os.killpg(process.pid, signal.SIGKILL)
    process.wait()


def _graphify(folder: Path, *arguments: str) -> None:
    # Without PYTHONSAFEPATH, a project file called queue.py would run in place of Python's.
    environment = clean_environment() | {"PYTHONUTF8": "1", "PYTHONSAFEPATH": "1"}
    with tempfile.TemporaryFile() as output:  # a pipe would also wait for the workers
        process = subprocess.Popen(
            [*COMMAND, *arguments],
            cwd=folder,
            env=environment,
            stdin=subprocess.DEVNULL,
            stdout=output,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        try:
            code = process.wait(TIME_LIMIT)
        except subprocess.TimeoutExpired:
            _stop(process)
            raise GraphifyError(f"graphify {arguments[0]} took more than {TIME_LIMIT} s") from None
        if code:
            output.seek(0)
            lines = output.read().decode("utf-8", "replace").strip().splitlines()
            raise GraphifyError(f"graphify {arguments[0]}: {lines[-1] if lines else 'no reason'}")


def build(folder: Path) -> None:
    """Builds the graph of a folder that has none yet."""
    _graphify(folder, "update", ".")
    file = folder / GRAPH
    graph = json.loads(file.read_text(encoding="utf-8"))
    add_links(graph, working_view(disk_source(folder)), folder)
    file.write_text(json.dumps(graph), encoding="utf-8", newline="\n")
    # Draws the picture again, now with the added links. --no-label avoids an AI service.
    _graphify(folder, "cluster-only", ".", "--no-label")


def _replace(source: Path, target: Path) -> None:
    """Swaps a file in whole. Windows refuses while another program is reading the old one."""
    new = target.with_name(f"{target.name}.new")
    new.write_bytes(source.read_bytes())
    for attempt in range(40):
        try:
            if target.exists():
                target.chmod(stat.S_IREAD | stat.S_IWRITE)
            new.replace(target)
            return
        except PermissionError:
            if attempt == 39:
                raise
            time.sleep(0.05)


def _publish(folder: Path, root: Path) -> None:
    made = [one for one in (folder / OUTPUT).glob("*") if one.is_file()]
    for file in sorted(made, key=lambda one: one.name == Path(GRAPH).name):  # the graph last
        _replace(file, root / OUTPUT / file.name)


def _refresh_once(root: Path, build: Callable[[Path], None]) -> bool:
    """Gives whether the graph now matches the files.

    It is built from a copy, so it holds exactly the files its stamp names, even if they
    change meanwhile, and nothing from an earlier graph.
    """
    before = read_stamp(root)
    if is_current(root, before, fingerprint(root)):
        return True
    began = time.monotonic()
    try:
        with tempfile.TemporaryDirectory(
            prefix="project-graph-", ignore_cleanup_errors=True
        ) as temporary:
            folder = Path(temporary) / root.resolve().name
            folder.mkdir()
            files = snapshot(root, folder)
            build(folder)
            _publish(folder, root)
    except Exception as error:
        reason = str(error) or type(error).__name__
        old = before or Stamp("", "", 0, None)
        write_stamp(root, old._replace(error=reason))
        raise
    seconds = round(time.monotonic() - began, 1)
    write_stamp(root, Stamp(files, graph_fingerprint(root) or "", seconds, None))
    return files == fingerprint(root)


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
    marker = control(root) / "requested"
    marker.parent.mkdir(parents=True, exist_ok=True)
    marker.touch()
    problem: Exception | None = None
    while marker.exists():
        with _turn(root) as is_ours:
            if not is_ours:
                return False
            while marker.exists():
                marker.unlink()
                try:
                    for _ in range(TRIES):
                        if _refresh_once(root, build):
                            break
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
