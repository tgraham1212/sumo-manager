"""Writes files so that a program reading one sees the old content or the new, never half."""

import secrets
import stat
import time
from collections.abc import Callable
from pathlib import Path


def _insist(target: Path, work: Callable[[], None]) -> None:
    """Windows refuses while another program is reading the file, or if it is read-only."""
    for attempt in range(40):
        try:
            if target.exists():
                target.chmod(stat.S_IREAD | stat.S_IWRITE)
            work()
            return
        except PermissionError:
            if attempt == 39:
                raise
            time.sleep(0.05)


def replace_file(target: Path, content: bytes) -> None:
    """Swaps a file in whole."""
    new = target.with_name(f".{secrets.token_hex(4)}.new")  # no file of the owner's has it
    try:
        new.write_bytes(content)
        _insist(target, lambda: new.replace(target) and None)
    finally:
        new.unlink(missing_ok=True)


def remove_file(target: Path) -> None:
    _insist(target, lambda: target.unlink(missing_ok=True))
