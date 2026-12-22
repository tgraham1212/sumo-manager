"""Runs work after git events, one run at a time. The git hooks start it with a folder."""

import hashlib
import os
import signal
import subprocess
import sys
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager, suppress
from pathlib import Path

from tools.checks import ROOT
from tools.gitread import as_text, git

NO_WIKI = "SUMO_MANAGER_NO_WIKI"  # set by the tests, so that hooks leave the real wiki alone


def git_path(root: Path, *question: str) -> Path:
    return Path(as_text(git(root, "rev-parse", "--path-format=absolute", *question)).strip())


def home_of(root: Path) -> Path:
    """The main folder of the repository, whichever worktree this is.

    Its tools do the work, because a program that runs from a worktree's own folder would
    stop git from removing that worktree.
    """
    return git_path(root, "--git-common-dir").parent


def python_of(home: Path) -> Path:
    places = (home / ".venv/Scripts/python.exe", home / ".venv/bin/python")
    return next((one for one in places if one.exists()), Path(sys.executable))


def control(root: Path, name: str, folder: Path | None = None) -> Path:
    """Where some work keeps its lock and marker: inside the main repository's `.git`.

    In the project's own folder, an open lock would stop git from removing a worktree. Work
    that is separate for each worktree names the folder.
    """
    place = git_path(root, "--git-common-dir") / name
    if folder is None:
        return place
    return place / hashlib.sha256(os.path.normcase(folder.resolve()).encode()).hexdigest()[:16]


@contextmanager
def lock(folder: Path) -> Iterator[bool]:
    """Gives whether the lock was free. The operating system releases it if the program stops."""
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "lock").open("a+b") as file:
        try:
            if os.name == "nt":
                import msvcrt

                file.seek(0)
                msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            yield False
            return
        try:
            yield True
        finally:
            if os.name == "nt":
                file.seek(0)
                msvcrt.locking(file.fileno(), msvcrt.LK_UNLCK, 1)


def is_running(folder: Path) -> bool:
    if not (folder / "lock").exists():
        return False
    with lock(folder) as is_free:
        return not is_free


@contextmanager
def _turn(folder: Path) -> Iterator[bool]:
    """The lock, waiting briefly, because asking whether work is running holds it for a moment."""
    for _ in range(5):
        with lock(folder) as is_free:
            if is_free:
                yield True
                return
        time.sleep(0.05)
    yield False


def take_turns(folder: Path, work: Callable[[], None]) -> bool:
    """Does the work, or gives False when it is already running, which will then run again."""
    marker = folder / "requested"
    folder.mkdir(parents=True, exist_ok=True)
    marker.touch()
    problem: Exception | None = None
    while marker.exists():
        with _turn(folder) as is_ours:
            if not is_ours:
                return False
            while marker.exists():
                marker.unlink()
                try:
                    work()
                    problem = None
                except Exception as error:  # a waiting request still gets its turn
                    problem = error
    if problem is not None:
        raise problem
    return True


def _stop_with_children(process: subprocess.Popen[bytes]) -> None:
    if os.name == "nt":
        command = ["taskkill", "/F", "/T", "/PID", str(process.pid)]
        subprocess.run(command, capture_output=True, check=False)
    else:
        with suppress(ProcessLookupError):
            os.killpg(process.pid, signal.SIGKILL)
    process.kill()
    with suppress(subprocess.TimeoutExpired):
        process.communicate(timeout=5)


def run_within(
    limit: float,
    command: list[str],
    *,
    cwd: Path | None = None,
    env: dict[str, str] | None = None,
    stdin: bytes = b"",
) -> subprocess.CompletedProcess[bytes]:
    """Runs a program, and raises TimeoutExpired after the limit in seconds.

    `subprocess.run` stops only the program itself. Git starts another one for a connection,
    and Python would then wait for that one without a limit.
    """
    pipe = subprocess.PIPE
    process = subprocess.Popen(
        command, cwd=cwd, env=env, stdin=pipe, stdout=pipe, stderr=pipe, start_new_session=True
    )
    try:
        output, problem = process.communicate(stdin, timeout=limit)
    except BaseException:
        _stop_with_children(process)
        raise
    return subprocess.CompletedProcess(command, process.returncode, output, problem)


def start(module: str, *arguments: str, home: Path = ROOT) -> None:
    """Runs one of the project's tools in the background, so that git does not wait.

    Git's own settings would point it at another repository when a hook starts it, and
    nobody could answer a question it asked.
    """
    environment = {name: one for name, one in os.environ.items() if not name.startswith("GIT_")}
    environment |= {"GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"}
    hidden = 0
    if sys.platform == "win32":
        hidden = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP
    subprocess.Popen(
        [sys.executable if home == ROOT else str(python_of(home)), "-m", module, *arguments],
        cwd=home,
        env=environment,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=hidden,
        start_new_session=True,
    )


def after_git(folder: str) -> None:
    """The graph belongs to the folder git is in. The wiki shows `main`, so it has no folder."""
    start("tools.graph", "refresh", "--folder", folder)
    if not os.environ.get(NO_WIKI):
        start("tools.wiki", "update")


if __name__ == "__main__":
    after_git(sys.argv[1])
