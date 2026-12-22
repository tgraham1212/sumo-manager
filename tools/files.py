"""Writes files so that a program reading one sees the old content or the new, never half."""

import stat
import time
from pathlib import Path


def replace_file(target: Path, content: bytes) -> None:
    """Swaps a file in whole. Windows refuses while another program is reading the old one."""
    new = target.with_name(f"{target.name}.new")
    new.write_bytes(content)
    for attempt in range(40):
        try:
            if target.exists():
                target.chmod(stat.S_IREAD | stat.S_IWRITE)
            new.replace(target)
            return
        except PermissionError:
            if attempt == 39:
                new.unlink()
                raise
            time.sleep(0.05)
