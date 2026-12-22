"""Builds small projects in temporary folders for testing the requirements tool."""

import subprocess
from pathlib import Path

NO_REPLY = "123+someone" + "@" + "users.noreply.github.com"
SCENARIO = "#### Scenario: It happens\n- **WHEN** it starts\n- **THEN** it ends"
TEST_EVIDENCE = "Test: `tests/test_bout.py::test_same_seed` @1"


def requirement(
    id: str,
    traces: str | None = None,
    *,
    title: str = "A title",
    statement: str = "The game SHALL finish a bout within 60 s.",
    verified: str = TEST_EVIDENCE,
    criticality: str = "Medium",
    revision: str = "1",
    extra: str = "",
    scenarios: str = SCENARIO,
) -> str:
    lines = [f"### Requirement: {id} {title}", statement, ""]
    if traces is not None:
        lines.append(f"**Traces to:** {traces}")
    lines += [f"**Verified by:** {verified}", f"**Criticality:** {criticality}"]
    lines.append(f"**Revision:** {revision}")
    if extra:
        lines.append(extra)
    return "\n".join([*lines, "", scenarios, ""])


def need(id: str = "Bouts", **changed: str) -> str:
    return requirement(id, None, **{"verified": "Children", **changed})


class Project:
    """A valid project: the need Bouts, its child Bouts.1 and its grandchild Bouts.1.1."""

    def __init__(self, root: Path):
        self.root = root
        self.write("tests/test_bout.py", "def test_same_seed():\n    pass\n")
        self.write(
            "openspec/glossary.md",
            "# Glossary\n\n## Terms\n\n- **Bout:** a match.\n\n## Banned Terms\n\n- fast\n- etc.\n",
        )
        self.write("openspec/retired-requirements.md", "# Retired\n\n| ID | Was |\n|---|---|\n")
        self.write(
            "openspec/inspection-checklist.md",
            "# Checklist\n\n| Row | Requirement | How | Last checked | Result |\n"
            "|---|---|---|---|---|\n",
        )
        self.spec("needs", need())
        self.spec("bouts", requirement("Bouts.1", "Bouts@1"), requirement("Bouts.1.1", "Bouts.1@1"))

    def write(self, path: str, text: str) -> Path:
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf-8", newline="")
        return file

    def spec(self, capability: str, *blocks: str) -> None:
        text = f"# {capability} Specification\n\n## Purpose\nFor tests.\n\n## Requirements\n\n"
        self.write(f"openspec/specs/{capability}/spec.md", text + "\n".join(blocks))

    def change(
        self,
        name: str = "trial",
        *,
        capability: str = "bouts",
        added: tuple[str, ...] = (),
        modified: tuple[str, ...] = (),
        removed: tuple[str, ...] = (),
        renamed: tuple[tuple[str, str], ...] = (),
        proposal: str = "# Proposal\n",
    ) -> None:
        parts = ["# Spec Delta\n"]
        if added:
            parts += ["## ADDED Requirements\n", *added]
        if modified:
            parts += ["## MODIFIED Requirements\n", *modified]
        if removed:
            parts.append("## REMOVED Requirements\n")
            parts += [f"### Requirement: {heading}\n**Reason**: Gone\n" for heading in removed]
        if renamed:
            parts.append("## RENAMED Requirements\n")
            for old, new in renamed:
                parts.append(f"- FROM: `### Requirement: {old}`\n- TO: `### Requirement: {new}`\n")
        folder = f"openspec/changes/{name}"
        self.write(f"{folder}/proposal.md", proposal)
        self.write(f"{folder}/specs/{capability}/spec.md", "\n".join(parts))

    def git(self, *arguments: str) -> str:
        done = subprocess.run(
            ["git", "-C", str(self.root), *arguments],
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        return done.stdout.strip()

    def start_git(self) -> None:
        self.git("init", "-b", "main")
        for name, value in {
            "user.name": "Someone",
            "user.email": NO_REPLY,
            "core.autocrlf": "false",
            "core.hooksPath": "no-hooks",
        }.items():
            self.git("config", name, value)
