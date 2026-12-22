"""An update is honest about its result and touches only its own files (Project.6.4 to 6.6)."""

import hashlib
import json
import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest

from tests.req_project import requirement
from tests.wiki_project import WikiProject, link
from tools import background
from tools.background import start
from tools.checks import ROOT
from tools.wiki import update as updating
from tools.wiki.__main__ import main
from tools.wiki.backup import BackupError
from tools.wiki.pages import NOTICE
from tools.wiki.place import PlaceError, setup
from tools.wiki.update import update

AT = "@"  # apart, so that an invented address is not taken for an email address


@pytest.fixture
def project(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> WikiProject:
    project = WikiProject(tmp_path)
    setup(project.root, project.wiki)
    monkeypatch.setattr(updating, "backup", lambda wiki, made: {})
    return project


def status_note(project: WikiProject) -> str:
    return (project.wiki / "generated/Status.md").read_text(encoding="utf-8")


def snapshot(project: WikiProject) -> dict[str, tuple[bytes, int]]:
    files = (one for one in project.wiki.rglob("*") if one.is_file())
    return {
        one.relative_to(project.wiki).as_posix(): (one.read_bytes(), one.stat().st_mtime_ns)
        for one in files
    }


def test_every_page_shows_its_version(project: WikiProject):
    commit = project.publish("Second (#2)")
    assert update(project.root) is True
    generated = [one for one in (project.wiki / "generated").rglob("*.md")]
    assert len(generated) > 10
    for page in generated:
        if page.name != "Status.md":
            assert NOTICE in page.read_text(encoding="utf-8"), page
    note = status_note(project)
    assert commit[:7] in note
    assert "[!success]" in note


def test_pages_follow_main(project: WikiProject):
    update(project.root)
    other = project.root.parent / "elsewhere"
    subprocess.run(["git", "clone", "-q", str(project.github), str(other)], check=True)
    helper = WikiProject.__new__(WikiProject)
    helper.root, helper.github, helper.wiki = other, project.github, project.wiki
    for name in ("user.name", "user.email"):
        helper.git("config", name, project.git("config", name))
    helper.write("docs/merged.md", "# Merged on the website\n")
    commit = helper.publish()
    update(project.root)
    assert (project.wiki / "generated/documents/docs/merged.md").exists()
    assert commit[:7] in status_note(project)
    assert not (project.root / "docs/merged.md").exists()


def test_failure_is_shown_on_the_pages(project: WikiProject, monkeypatch: pytest.MonkeyPatch):
    commit = project.git("rev-parse", "HEAD")
    update(project.root)
    project.github.rename(project.github.with_name("moved.git"))
    with pytest.raises(updating.UpdateError, match="GitHub"):
        update(project.root)
    note = status_note(project)
    assert "[!warning]" in note
    assert "GitHub could not be reached" in note
    assert commit[:7] in note
    project.github.with_name("moved.git").rename(project.github)
    update(project.root)
    assert "[!success]" in status_note(project)

    def fail(main):
        raise ValueError("a page went wrong")

    monkeypatch.setattr(updating, "pages", fail)
    newer = project.publish()
    with pytest.raises(updating.UpdateError, match="a page went wrong"):
        update(project.root)
    note = status_note(project)
    assert "a page went wrong" in note
    assert commit[:7] in note  # the pages still match the older one
    assert newer[:7] not in note


def test_backup_failure_does_not_stop_the_pages(
    project: WikiProject, monkeypatch: pytest.MonkeyPatch
):
    def fail(wiki, made):
        raise BackupError("the backup is public")

    monkeypatch.setattr(updating, "backup", fail)
    commit = project.publish()
    with pytest.raises(updating.UpdateError, match="public"):
        update(project.root)
    assert commit[:7] in status_note(project)
    assert "the backup is public" in status_note(project)


def test_interrupted_update_is_not_called_current(
    project: WikiProject, monkeypatch: pytest.MonkeyPatch
):
    update(project.root)
    project.write("docs/rules.md", "# New rules\n")
    project.publish()
    real = updating.replace_file

    def stop(target: Path, content: bytes) -> None:
        if target.name == "rules.md":
            raise KeyboardInterrupt
        real(target, content)

    monkeypatch.setattr(updating, "replace_file", stop)
    with pytest.raises(KeyboardInterrupt):
        update(project.root)
    assert "[!warning]" in status_note(project)
    assert "not finish" in status_note(project)


def test_unchanged_pages_are_not_written(project: WikiProject):
    update(project.root)
    before = snapshot(project)
    time.sleep(0.05)
    update(project.root)
    changed = {path for path, one in snapshot(project).items() if one != before[path]}
    assert changed <= {"generated/Status.md", "generated/.made.json"}


def test_no_wiki_is_not_an_error(tmp_path: Path, capsys: pytest.CaptureFixture[str]):
    project = WikiProject(tmp_path)
    assert main(["update"], project.root) == 0
    assert main(["status"], project.root) == 0
    assert "no wiki" in capsys.readouterr().out
    assert not (project.wiki / "generated").exists()


def test_commands(project: WikiProject, capsys: pytest.CaptureFixture[str]):
    assert main(["setup", str(project.root)], project.root) == 1
    assert "inside this repository" in capsys.readouterr().err
    assert main(["setup", str(project.wiki), "--backup", "someone/notes"], project.root) == 0
    assert (project.wiki / ".backup").is_dir()
    assert main(["status"], project.root) == 1  # not updated yet
    assert main(["update"], project.root) == 0
    capsys.readouterr()
    assert main(["status"], project.root) == 0
    out = capsys.readouterr().out
    assert str(project.wiki) in out
    assert project.git("rev-parse", "--short=7", "HEAD") in out


def test_request_during_an_update(project: WikiProject, monkeypatch: pytest.MonkeyPatch):
    real, runs = updating.pages, []

    def busy(main):
        runs.append(1)
        if len(runs) == 1:
            project.write("docs/late.md", "# Late\n")
            project.publish()
            assert update(project.root) is False
        return real(main)

    monkeypatch.setattr(updating, "pages", busy)
    assert update(project.root) is True
    assert len(runs) == 2
    assert (project.wiki / "generated/documents/docs/late.md").exists()


def test_other_files_are_left_alone(project: WikiProject):
    notes = {
        "wiki/index.md": b"# Mine\r\n",
        "generated/My note.md": b"mine",
        "generated/Home.md.new": b"mine",
        "generated/requirements/Bouts.1.md": b"mine, with the name of a page",
        "generated/documents/docs/Ünïcode ノート.md": "ノート".encode(),
    }
    for path, text in notes.items():
        project.note(path, text)
    with pytest.raises(updating.UpdateError, match="Bouts.1.md"):
        update(project.root)
    assert "generated/requirements/Bouts.1.md" in status_note(project)
    assert "[!warning]" in status_note(project)
    project.spec("bouts", requirement("Bouts.2", "Bouts@1; Saves@1"))
    project.write("docs/guide.md", "# Shorter\n")
    project.git("rm", "-q", "docs/rules.md")
    project.publish()
    update(project.root)
    for path, text in notes.items():
        assert (project.wiki / path).read_bytes() == text
    assert "[!success]" in status_note(project)
    assert not (project.wiki / "generated/documents/docs/rules.md").exists()


def kept(project: WikiProject) -> list[bytes]:
    folder = project.wiki / updating.KEPT
    return [one.read_bytes() for one in folder.rglob("*")] if folder.exists() else []


def test_note_in_place_of_a_page_is_left_alone(project: WikiProject):
    update(project.root)
    project.note("generated/requirements/Bouts.1.md", "# My own note")
    with pytest.raises(updating.UpdateError, match="Bouts.1.md"):
        update(project.root)
    page = project.wiki / "generated/requirements/Bouts.1.md"
    assert page.read_text(encoding="utf-8") == "# My own note"
    page.unlink()
    update(project.root)
    assert NOTICE in page.read_text(encoding="utf-8")


def test_note_called_status_is_left_alone(project: WikiProject):
    project.note("generated/Status.md", "# My own note")
    with pytest.raises(updating.UpdateError, match="Status.md"):
        update(project.root)
    assert status_note(project) == "# My own note"


def test_edited_page_is_kept_aside(project: WikiProject):
    update(project.root)
    page = project.wiki / "generated/requirements/Bouts.1.md"
    original = page.read_bytes()
    page.write_bytes(original + b"My words\n")
    gone = project.wiki / "generated/documents/docs/rules.md"
    gone.write_bytes(gone.read_bytes() + b"More words\n")
    project.git("rm", "-q", "docs/rules.md")
    project.publish()
    update(project.root)
    assert page.read_bytes() == original
    assert not gone.exists()
    assert sorted(one.splitlines()[-1] for one in kept(project)) == [b"More words", b"My words"]


def test_table_changed_in_obsidian_is_replaced(project: WikiProject):
    """Moving a column there also removes the line that says the update made it."""
    update(project.root)
    table = project.wiki / "generated/Requirements.base"
    original = table.read_bytes()
    table.write_bytes(b"views: []\n")
    update(project.root)
    assert table.read_bytes() == original
    assert kept(project) == [b"views: []\n"]


def test_list_that_names_other_files_removes_nothing(project: WikiProject, tmp_path: Path):
    update(project.root)
    made = project.wiki / "generated/.made.json"
    record = json.loads(made.read_text(encoding="utf-8"))
    note = project.note("wiki/index.md", f"{NOTICE}\nmine")
    other = tmp_path / "other.md"
    other.write_text(f"{NOTICE}\nmine", encoding="utf-8")
    for path in ("wiki/index.md", "generated/../wiki/index.md", "../other.md", other.as_posix()):
        record["files"][path] = hashlib.sha256(note.read_bytes()).hexdigest()
    made.write_text(json.dumps(record), encoding="utf-8")
    update(project.root)
    assert note.exists()
    assert other.exists()


def test_copy_of_a_page_belongs_to_the_owner(
    project: WikiProject, monkeypatch: pytest.MonkeyPatch
):
    """Obsidian's "Make a copy" puts it beside the page."""
    update(project.root)
    page = (project.wiki / "generated/Home.md").read_bytes()
    copy = project.note("generated/Home 1.md", page + b"My words\n")
    later = project.note("generated/documents/docs/later.md", page)
    project.write("docs/later.md", "# Later\n")
    project.publish()
    asked = []
    monkeypatch.setattr(updating, "backup", lambda wiki, made: asked.append(made) or {})
    with pytest.raises(updating.UpdateError, match="later.md"):
        update(project.root)
    assert copy.read_bytes() == page + b"My words\n"
    assert later.read_bytes() == page
    assert "generated/Home.md" in asked[0]
    assert "generated/Status.md" in asked[0]
    assert not {"generated/Home 1.md", "generated/documents/docs/later.md"} & asked[0]


def test_wiki_that_is_refused_later_says_so(project: WikiProject):
    update(project.root)
    subprocess.run(["git", "init", "-q", str(project.wiki.parent)], check=True)
    with pytest.raises(PlaceError, match="another repository"):
        update(project.root)
    assert "[!warning]" in status_note(project)
    assert "another repository" in status_note(project)


def test_folder_linked_to_another_place_is_not_written(project: WikiProject, tmp_path: Path):
    outside = tmp_path / "outside"
    outside.mkdir()
    (project.wiki / "generated").mkdir()
    link(project.wiki / "generated/documents", outside)
    with pytest.raises(updating.UpdateError, match="documents"):
        update(project.root)
    assert list(outside.iterdir()) == []


def test_stopped_update_leaves_no_copies(project: WikiProject, monkeypatch: pytest.MonkeyPatch):
    """Only the owner's changes are worth keeping, not pages that were half updated."""
    update(project.root)
    project.write("docs/guide.md", "# New guide\n")
    project.write("docs/rules.md", "# New rules\n")
    project.publish()
    real = updating.replace_file

    def stop(target: Path, content: bytes) -> None:
        if target.name == "rules.md":
            raise KeyboardInterrupt
        real(target, content)

    monkeypatch.setattr(updating, "replace_file", stop)
    with pytest.raises(KeyboardInterrupt):
        update(project.root)
    monkeypatch.setattr(updating, "replace_file", real)
    project.write("docs/guide.md", "# Newer guide\n")
    project.publish()
    update(project.root)
    assert kept(project) == []
    assert "Newer guide" in (project.wiki / "generated/documents/docs/guide.md").read_text("utf-8")


def test_removed_requirement_loses_its_page(project: WikiProject):
    update(project.root)
    page = project.wiki / "generated/requirements/Saves.1.md"
    assert page.exists()
    project.spec("bouts", requirement("Bouts.1", "Bouts@1"))
    project.publish()
    update(project.root)
    assert not page.exists()
    assert (project.wiki / "generated/requirements/Bouts.1.md").exists()
    assert kept(project) == []


@pytest.mark.parametrize("text", [None, "{", '{"files": 3}', '{"unknown": 1, "files": {}}'])
def test_lost_list_of_files(project: WikiProject, text: str | None):
    """The pages are known by their first line, so none stays behind with old text."""
    update(project.root)
    project.note("generated/My note.md", "mine")
    made = project.wiki / "generated/.made.json"
    made.unlink() if text is None else made.write_text(text, encoding="utf-8")
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", title="A new title"))
    project.publish()
    update(project.root)
    assert "A new title" in (project.wiki / "generated/requirements/Bouts.1.md").read_text("utf-8")
    assert not (project.wiki / "generated/requirements/Saves.1.md").exists()
    assert (project.wiki / "generated/My note.md").read_bytes() == b"mine"
    assert "[!success]" in status_note(project)


def test_document_renamed_only_in_case(project: WikiProject):
    update(project.root)
    project.git("mv", "docs/rules.md", "docs/moving.md")
    project.git("mv", "docs/moving.md", "docs/Rules.md")
    project.publish()
    update(project.root)
    folder = project.wiki / "generated/documents/docs"
    assert "Rules.md" in {one.name for one in folder.iterdir()}


def test_folder_takes_the_name_of_a_page(project: WikiProject):
    project.write("docs/a.md", "# A\n")
    project.publish()
    update(project.root)
    (project.wiki / "generated/documents/docs/a.md").chmod(0o444)
    project.git("rm", "-q", "docs/a.md")
    project.write("docs/a.md/inner.md", "# Inner\n")
    project.publish()
    update(project.root)
    assert (project.wiki / "generated/documents/docs/a.md/inner.md").exists()


def test_success_is_not_shown_before_github_was_reached(
    project: WikiProject, monkeypatch: pytest.MonkeyPatch
):
    """The backup can take minutes, and the PC can be turned off during it."""
    update(project.root)
    seen = []

    def look(wiki: Path, made: set[str]) -> dict[str, str]:
        seen.append(status_note(project))
        return {}

    monkeypatch.setattr(updating, "backup", look)
    project.github.rename(project.github.with_name("moved.git"))
    with pytest.raises(updating.UpdateError):
        update(project.root)
    assert "[!warning]" in seen[0]


def test_project_without_a_remote_is_told(project: WikiProject):
    update(project.root)
    project.git("remote", "rename", "origin", "elsewhere")
    with pytest.raises(updating.UpdateError):
        update(project.root)
    assert "[!warning]" in status_note(project)


@pytest.mark.parametrize(
    ("address", "site"),
    [
        ("https://github.com/a/b.git", "https://github.com/a/b"),
        (f"https://me:hidden{AT}github.com/a/b.git", "https://github.com/a/b"),
        (f"https://hidden{AT}github.com/a/b", "https://github.com/a/b"),
        ("git@github.com:a/b.git", "https://github.com/a/b"),
        (f"https://me:hidden{AT}example.com/a/b.git", "https://example.com/a/b"),
    ],
)
def test_password_in_an_address_is_not_shown(project: WikiProject, address: str, site: str):
    project.git("remote", "set-url", "origin", address)
    assert updating._site(project.root) == site


def test_owners_git_is_not_disturbed(project: WikiProject):
    """Moving the owner's copy of main could make their own `git pull` fail."""
    other = project.root.parent / "elsewhere"
    subprocess.run(["git", "clone", "-q", str(project.github), str(other)], check=True)
    who = ["-c", "user.name=x", "-c", "user.email=x"]
    more = ["git", "-C", str(other), *who, "commit", "-q", "--allow-empty", "-m", "More (#9)"]
    subprocess.run(more, check=True)
    subprocess.run(["git", "-C", str(other), "push", "-q"], check=True)
    before = project.git("rev-parse", "origin/main")
    update(project.root)
    assert project.git("rev-parse", "origin/main") == before
    newer = subprocess.run(
        ["git", "-C", str(other), "rev-parse", "HEAD"], check=True, capture_output=True, text=True
    ).stdout
    assert newer[:7] in status_note(project)


def test_git_hooks_start_the_update(monkeypatch: pytest.MonkeyPatch):
    started = []
    monkeypatch.setattr(background, "start", lambda *arguments: started.append(arguments))
    background.after_git("a folder")
    assert started == [("tools.graph", "refresh", "--folder", "a folder")]  # as in the tests
    monkeypatch.delenv(background.NO_WIKI)
    background.after_git("a folder")
    assert started[-1] == ("tools.wiki", "update")


def test_session_start(tmp_path: Path):
    """The command in Claude Code's settings starts the update, says nothing, and never fails."""
    settings = json.loads((ROOT / ".claude/settings.json").read_text(encoding="utf-8"))
    ((entry,),) = [one["hooks"] for one in settings["hooks"]["SessionStart"]]
    shell = shutil.which("sh") or shutil.which("bash")
    assert shell
    project = tmp_path / "a project"
    (project / "tools/wiki").mkdir(parents=True)
    stand_in = "import sys, pathlib\npathlib.Path('asked').write_text(' '.join(sys.argv[1:]))\n"
    for code, name in ((stand_in + "print('noise')\n", "asked"), ("raise SystemExit(3)", "")):
        (project / "tools/wiki/__main__.py").write_text(code, encoding="utf-8")
        done = subprocess.run(
            [shell, "-c", entry["command"]],
            env={**os.environ, "CLAUDE_PROJECT_DIR": project.as_posix()},
            capture_output=True,
        )
        assert (done.returncode, done.stdout, done.stderr) == (0, b"", b"")
        if name:
            assert (project / name).read_text() == "update --background"


def test_background_update(project: WikiProject, monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    """The hooks and the session start return at once, and git's settings do not mislead them."""
    assert main(["update", "--background"], project.root) == 0  # turned off in the tests
    assert not (project.wiki / "generated").exists()
    monkeypatch.setenv("GIT_DIR", str(tmp_path / "elsewhere"))
    began = time.monotonic()
    start("tools.wiki", "--project", str(project.root), "update")
    assert time.monotonic() - began < 2
    end = time.monotonic() + 20
    note = project.wiki / "generated/Status.md"
    while not (note.exists() and "no backup is set up" in note.read_text("utf-8")):
        assert time.monotonic() < end
        time.sleep(0.1)
    assert (project.wiki / "generated/Home.md").exists()
