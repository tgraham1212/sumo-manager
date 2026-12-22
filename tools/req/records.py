"""Reads the tables and lists the rules refer to: glossary, retired IDs and checklist."""

import re
from datetime import date
from pathlib import Path
from typing import NamedTuple

GLOSSARY = "openspec/glossary.md"
RETIRED = "openspec/retired-requirements.md"
CHECKLIST = "openspec/inspection-checklist.md"
DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")


class Row(NamedTuple):
    covers: tuple[str, ...]  # "Project.1@2"
    checked: str  # a date, or empty


def _read(root: Path, path: str) -> str:
    file = root / path
    return file.read_text(encoding="utf-8-sig") if file.exists() else ""


def _tables(text: str) -> list[list[str]]:
    """Each table row's cells, header rows included."""
    rows = []
    for line in text.splitlines():
        if line.startswith("|"):
            cells = [cell.strip() for cell in re.split(r"(?<!\\)\|", line.strip())[1:-1]]
            if not all(re.fullmatch(r":?-+:?", cell) for cell in cells):
                rows.append(cells)
    return rows


def as_date(text: str) -> date | None:
    try:
        return date.fromisoformat(text)
    except ValueError:
        return None


def banned_terms(root: Path) -> list[str]:
    _, _, section = _read(root, GLOSSARY).partition("## Banned Terms")
    section = section.split("\n## ")[0]
    return [line[2:].strip() for line in section.splitlines() if line.startswith("- ")]


def retired_ids(root: Path) -> set[str]:
    return {cells[0] for cells in _tables(_read(root, RETIRED)) if cells and cells[0] != "ID"}


def checklist(root: Path) -> dict[str, Row]:
    rows = {}
    date_column = 0
    for cells in _tables(_read(root, CHECKLIST)):
        if cells[0] == "Row":
            date_column = next(i for i, cell in enumerate(cells) if cell.startswith("Last"))
        elif len(cells) > date_column:
            found = DATE.search(cells[date_column])
            covers = tuple(part.strip() for part in cells[1].split(";"))
            rows[cells[0]] = Row(covers, found[0] if found and as_date(found[0]) else "")
    return rows
