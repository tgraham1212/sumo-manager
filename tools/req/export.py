"""Writes every requirement and its worked-out fields as one JSON document."""

import json
from typing import Any

from tools.req.facts import Facts, Project


def _object(facts: Facts) -> dict[str, Any]:
    one, evidence = facts.requirement, facts.requirement.evidence
    return {
        "id": one.id,
        "title": one.title,
        "statement": one.statement,
        "rationale": one.rationale,
        "criticality": one.criticality,
        "revision": one.revision,
        "tbr": one.tbr,
        "scenarios": [scenario._asdict() for scenario in one.scenarios],
        "parents": [
            {
                "id": link.parent,
                "reviewed": link.reviewed,
                "suspect": link.parent in facts.suspect_parents,
            }
            for link in one.links
        ],
        "children": facts.children,
        "evidence": evidence
        and {
            "method": evidence.method,
            "text": evidence.text,
            "tests": [
                {"name": test, "result": result}
                for test, result in zip(evidence.tests, facts.results, strict=True)
            ],
            "row": evidence.row,
            "checked": facts.checked,
            "confirmed": evidence.confirmed,
            "planned": evidence.planned,
        },
        "reopened": facts.is_reopened,
        "upstream_suspect": facts.is_upstream_suspect,
        "state": facts.state,
        "history": [event._asdict() for event in facts.events],
        "capability": one.capability,
        "path": one.path,
        "line": one.line,
        "change": one.change,
    }


def export(project: Project) -> str:
    """Primary parents come first, and requirements are in ID order."""
    objects = [_object(project.facts(id)) for id in project.ids]
    return json.dumps({"requirements": objects}, indent=2, ensure_ascii=False) + "\n"
