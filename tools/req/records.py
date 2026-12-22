"""Reads the files the rules refer to: glossary, retired IDs and checklist."""

import re
from datetime import date
from pathlib import Path
from typing import NamedTuple

GLOSSARY = "openspec/glossary.md"
RETIRED = "openspec/retired-requirements.md"
CHECKLIST = "openspec/inspection-checklist.md"
DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")
BANNED = re.compile(r"^## Banned Terms\s*$(.*?)(?=^## |\Z)", re.MULTILINE | re.DOTALL | re.I)


class Unreadable(ValueError):
    """A file is missing or damaged. A rule that depends on it would pass without checking."""

    def __init__(self, path: str, reason: str):
        super().__init__(f"{path}: {reason}")
        self.path = path
        self.reason = reason


class Row(NamedTuple):
    covers: tuple[str, ...]  # "Project.1@2"
    checked: date | None
    passed: bool


def read_text(root: Path, path: str) -> str:
    try:
        return (root / path).read_text(encoding="utf-8-sig")
    except FileNotFoundError:
        raise Unreadable(path, "the file is missing") from None
    except UnicodeDecodeError:
        raise Unreadable(path, "the file is not saved as UTF-8") from None


def _table(root: Path, path: str, *columns: str) -> list[list[str]]:
    """The chosen columns of every table whose first column has the first name."""
    chosen: list[int] | None = None
    in_table = is_found = False
    rows = []
    for line in read_text(root, path).splitlines():
        if not line.startswith("|"):
            in_table = False
            continue
        cells = [cell.strip() for cell in re.split(r"(?<!\\)\|", line.strip())[1:]]
        if not in_table:
            in_table, chosen = True, None
            header = [cell.casefold() for cell in cells]
            if header[0] == columns[0]:
                places = [
                    next((n for n, cell in enumerate(header) if cell.startswith(name)), None)
                    for name in columns
                ]
                if None in places:
                    names = ", ".join(columns)
                    raise Unreadable(path, f"a table needs columns that start with: {names}")
                chosen = [place for place in places if place is not None]
                is_found = True
        elif chosen and not all(re.fullmatch(r":?-+:?|", cell) for cell in cells):
            rows.append([cells[place] if place < len(cells) else "" for place in chosen])
    if not is_found:
        raise Unreadable(path, f"there is no table whose first column is '{columns[0]}'")
    return rows


def as_date(text: str) -> date | None:
    try:
        return date.fromisoformat(text)
    except ValueError:
        return None


def banned_terms(root: Path) -> list[str]:
    section = BANNED.search(read_text(root, GLOSSARY))
    if section is None:
        raise Unreadable(GLOSSARY, "there is no heading '## Banned Terms'")
    return [line[2:].strip() for line in section[1].splitlines() if line.startswith("- ")]


def retired_ids(root: Path) -> set[str]:
    return {id.strip("`") for (id,) in _table(root, RETIRED, "id")}


def checklist(root: Path) -> dict[str, Row]:
    rows = {}
    for name, covers, last, result in _table(
        root, CHECKLIST, "row", "requirement", "last", "result"
    ):
        found = DATE.search(last)
        rows[name] = Row(
            covers=tuple(part.strip() for part in covers.split(";")),
            checked=as_date(found[0]) if found else None,
            passed=re.match(r"passed\b", result, re.IGNORECASE) is not None,
        )
    return rows
