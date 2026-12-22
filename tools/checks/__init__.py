"""Checks that every change must pass. Run one with `uv run python -m tools.checks.<name>`."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
