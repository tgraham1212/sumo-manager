"""Installs git hooks that start both updates. They never fail git, wait, or touch edits."""

import shlex
from pathlib import Path

from tools.background import git_path, home_of, python_of

EVENTS = ("post-commit", "post-merge", "post-checkout", "post-rewrite")  # the last is a rebase
MARK = "# Written by: uv run python -m tools.graph hooks"


class HookError(RuntimeError):
    """A hook that is not ours is in the way."""


def install(root: Path) -> list[Path]:
    home = home_of(root)
    folder = git_path(root, "--git-path", "hooks")
    folder.mkdir(parents=True, exist_ok=True)
    hooks = [folder / name for name in EVENTS]
    for hook in hooks:
        if hook.exists() and MARK not in hook.read_text(encoding="utf-8", errors="replace"):
            raise HookError(f"{hook.name} already has another hook, so nothing was installed")
    text = f"""#!/bin/sh
{MARK}
# Updates the project graph and the wiki in the background. Problems here never stop git;
# `tools.graph status` and `tools.wiki status` show whether they are up to date.
folder=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd {shlex.quote(home.as_posix())} 2>/dev/null || exit 0
{shlex.quote(python_of(home).as_posix())} -m tools.background "$folder" </dev/null >/dev/null 2>&1
exit 0
"""
    for hook in hooks:
        hook.write_text(text, encoding="utf-8", newline="\n")
        hook.chmod(0o755)
    return hooks
