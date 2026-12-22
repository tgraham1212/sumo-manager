"""Installs git hooks that start a refresh. They never fail git, wait, or touch edits."""

import shlex
import sys
from pathlib import Path

from tools.gitread import as_text, git

EVENTS = ("post-commit", "post-merge", "post-checkout", "post-rewrite")  # the last is a rebase
MARK = "# Written by: uv run python -m tools.graph hooks"


class HookError(RuntimeError):
    """A hook that is not ours is in the way."""


def _path(root: Path, *question: str) -> Path:
    return Path(as_text(git(root, "rev-parse", "--path-format=absolute", *question)).strip())


def home_of(root: Path) -> Path:
    """The main folder of the repository, whichever worktree this is.

    Its tools do the work, because a program that runs from a worktree's own folder would
    stop git from removing that worktree.
    """
    return _path(root, "--git-common-dir").parent


def python_of(home: Path) -> Path:
    places = (home / ".venv/Scripts/python.exe", home / ".venv/bin/python")
    return next((one for one in places if one.exists()), Path(sys.executable))


def install(root: Path) -> list[Path]:
    home = home_of(root)
    folder = _path(root, "--git-path", "hooks")
    folder.mkdir(parents=True, exist_ok=True)
    hooks = [folder / name for name in EVENTS]
    for hook in hooks:
        if hook.exists() and MARK not in hook.read_text(encoding="utf-8", errors="replace"):
            raise HookError(f"{hook.name} already has another hook, so nothing was installed")
    text = f"""#!/bin/sh
{MARK}
# Starts a refresh of the project graph in the background. Problems here never stop git;
# `tools.graph status` shows whether the graph is up to date.
folder=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd {shlex.quote(home.as_posix())} 2>/dev/null || exit 0
{shlex.quote(python_of(home).as_posix())} -m tools.graph refresh --background \\
  --folder "$folder" </dev/null >/dev/null 2>&1
exit 0
"""
    for hook in hooks:
        hook.write_text(text, encoding="utf-8", newline="\n")
        hook.chmod(0o755)
    return hooks
