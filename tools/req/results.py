"""Reads test results from the reports in test-results/, in the JUnit format."""

import xml.etree.ElementTree as ElementTree
from pathlib import Path
from typing import Literal

Result = Literal["pass", "fail", "not run"]
FOLDER = "test-results"


def _reference(root: Path, case: ElementTree.Element) -> tuple[str, str] | None:
    """The test's file and its name as a requirement gives it."""
    name = case.get("name", "")
    if file := case.get("file"):
        return Path(file).as_posix(), name
    parts = case.get("classname", "").split(".")
    for length in range(len(parts), 0, -1):  # what follows the file's name is a class
        path = "/".join(parts[:length]) + ".py"
        if (root / path).is_file():
            return path, "::".join([*parts[length:], name.partition("[")[0]])
    return None


def _result(case: ElementTree.Element) -> Result:
    if case.find("failure") is not None or case.find("error") is not None:
        return "fail"
    return "pass" if case.find("skipped") is None else "not run"


def read_results(root: Path) -> dict[str, Result]:
    """Each test's latest result, with its cases combined: one failure fails the test."""
    reports = sorted((root / FOLDER).glob("*.xml"), key=lambda file: file.stat().st_mtime)
    results: dict[str, Result] = {}
    for report in reports:
        try:
            tree = ElementTree.parse(report)  # noqa: S314 - our own tools wrote it
        except ElementTree.ParseError:
            continue
        cases: dict[tuple[str, str], set[Result]] = {}
        for case in tree.iter("testcase"):
            if reference := _reference(root, case):
                cases.setdefault(reference, set()).add(_result(case))
        for (path, name), found in cases.items():
            file = root / path
            is_old = not file.is_file() or file.stat().st_mtime > report.stat().st_mtime
            combined: Result = "not run"
            if not is_old and "fail" in found:
                combined = "fail"
            elif not is_old and "pass" in found:
                combined = "pass"
            results[f"{path}::{name}"] = combined
    return results
