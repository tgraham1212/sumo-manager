"""Checks that every change must pass. Run one with `uv run python -m tools.checks.<name>`."""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# GitHub hides everything after an unclosed comment, so one runs to the end of the text.
COMMENT = re.compile(r"<!--.*?(?:-->|\Z)", re.DOTALL)
