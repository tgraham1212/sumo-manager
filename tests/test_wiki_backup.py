"""The owner's files are backed up, privately and without secrets (Project.6.7 to 6.9)."""

import subprocess
import sys
from pathlib import Path

import pytest

from tests.req_project import NO_REPLY
from tools.wiki import backup as backing
from tools.wiki.backup import BackupError, backup

KEY = "gh" + "p_" + "x7Kq2Lm9Rt4Wv8Zb3Nc6Yd1Hf5Jg0Ps2Aa4E"
MB = 1024 * 1024


class Wiki:
    def __init__(self, folder: Path):
        self.root = folder / "a wiki"
        self.github = folder / "notes.git"
        self.root.mkdir()
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(self.github)], check=True)
        self.git("init", "-q", "-b", "main")
        self.git("remote", "add", "origin", str(self.github))
        for name, value in {"user.name": "Someone", "user.email": NO_REPLY}.items():
            self.git("config", name, value)
        self.write(".gitignore", ".vault-meta/\n")
        self.write("wiki/index.md", "# Notes\r\n")

    def git(self, *arguments: str, at: Path | None = None) -> str:
        command = ["git", "-C", str(at or self.root), *arguments]
        done = subprocess.run(command, check=True, capture_output=True, encoding="utf-8")
        return done.stdout.strip()

    def write(self, path: str, text: str | bytes) -> Path:
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(text if isinstance(text, bytes) else text.encode())
        return file

    def sent(self) -> list[str]:
        """Every file in the backup."""
        listing = self.git("ls-tree", "-r", "-z", "--name-only", "main", at=self.github)
        return sorted(filter(None, listing.split("\0")))

    def everything_sent(self) -> bytes:
        """Every object in the backup, in every commit."""
        command = ["git", "-C", str(self.github), "cat-file", "--batch-all-objects", "--batch"]
        return subprocess.run(command, check=True, capture_output=True).stdout

    def is_empty(self) -> bool:
        return not self.git("for-each-ref", at=self.github)


@pytest.fixture
def wiki(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Wiki:
    monkeypatch.setattr(backing, "name_on_github", lambda address: "someone/notes")
    answer(monkeypatch, tmp_path, "print('true')")
    return Wiki(tmp_path)


def answer(monkeypatch: pytest.MonkeyPatch, folder: Path, code: str) -> None:
    """Puts a stand-in in the place of GitHub's command."""
    file = folder / "gh.py"
    file.write_text(f"import sys\n{code}\n", encoding="utf-8")
    monkeypatch.setattr(backing, "GH", [sys.executable, str(file)])


def test_backup_holds_the_owners_files(wiki: Wiki, tmp_path: Path):
    mine = {
        "wiki/decisions/Ünïcode ノート.md": b"# Why\r\nBecause.\n",
        ".raw/source.html": b"<p>saved</p>",
        "data/bouts.csv": b"a,b\r\n1,2\r\n",
        "data/[odd] *name.bin".replace("*", "+"): bytes(range(256)) * 10,
        "inbox/later.txt": b"",
    }
    for path, text in mine.items():
        wiki.write(path, text)
    wiki.write("generated/Home.md", "made")
    wiki.write(".vault-meta/run.json", "{}")
    wiki.write(".obsidian/workspace.json", "{}")
    wiki.write(".obsidian/app.json", "{}")
    assert backup(wiki.root) == {}
    copy = tmp_path / "copied back"
    wiki.git("clone", "-q", "-c", "core.autocrlf=false", str(wiki.github), str(copy))
    for path, text in mine.items():
        assert (copy / path).read_bytes() == text
    assert (copy / "wiki/index.md").read_bytes() == b"# Notes\r\n"
    assert set(wiki.sent()) == {*mine, ".gitignore", ".obsidian/app.json", "wiki/index.md"}


def test_ignore_rules_on_this_pc_do_not_hide_files(wiki: Wiki, tmp_path: Path):
    rules = tmp_path / "ignore"
    rules.write_text("*.csv\n", encoding="utf-8")
    wiki.git("config", "core.excludesFile", str(rules))
    wiki.write("data/bouts.csv", "a")
    assert backup(wiki.root) == {}
    assert "data/bouts.csv" in wiki.sent()


def test_first_backup(wiki: Wiki):
    assert wiki.is_empty()
    assert backup(wiki.root) == {}
    assert wiki.sent() == [".gitignore", "wiki/index.md"]
    commit = wiki.git("rev-parse", "main", at=wiki.github)
    assert backup(wiki.root) == {}  # nothing changed, so nothing is sent
    assert wiki.git("rev-parse", "main", at=wiki.github) == commit


def test_deleted_note_stays_in_the_history(wiki: Wiki):
    note = wiki.write("wiki/old.md", "worth keeping")
    backup(wiki.root)
    note.unlink()
    assert backup(wiki.root) == {}
    assert "wiki/old.md" not in wiki.sent()
    assert wiki.git("show", "main~1:wiki/old.md", at=wiki.github) == "worth keeping"


def test_large_file_is_listed(wiki: Wiki, monkeypatch: pytest.MonkeyPatch):
    with wiki.write("data/huge.bin", b"").open("r+b") as file:
        file.truncate(60 * MB)
    wiki.write("data/small.bin", b"1")
    for _ in range(2):
        left_out = backup(wiki.root)
        assert list(left_out) == ["data/huge.bin"]
        assert "50 MB" in left_out["data/huge.bin"]
    assert "data/small.bin" in wiki.sent()
    assert "data/huge.bin" not in wiki.sent()


def test_repository_inside_the_wiki_is_listed(wiki: Wiki):
    """Git would record only its name."""
    wiki.write("data/copied/notes.txt", "a")
    wiki.git("init", "-q", at=wiki.root / "data/copied")
    left_out = backup(wiki.root)
    assert [path.rstrip("/") for path in left_out] == ["data/copied"]


@pytest.mark.parametrize(
    "code",
    [
        "print('false')",
        "print('')",
        "sys.exit('could not resolve host')",
        "sys.exit('To get started with GitHub CLI, please run: gh auth login')",
    ],
)
def test_only_a_private_repository_is_used(
    wiki: Wiki, monkeypatch: pytest.MonkeyPatch, tmp_path: Path, code: str
):
    answer(monkeypatch, tmp_path, code)
    with pytest.raises(BackupError, match="private"):
        backup(wiki.root)
    assert wiki.is_empty()


def test_missing_program_is_told(wiki: Wiki, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(backing, "GITLEAKS", ["no-such-program"])
    with pytest.raises(BackupError, match="no-such-program"):
        backup(wiki.root)
    monkeypatch.setattr(backing, "GH", ["no-such-program"])
    with pytest.raises(BackupError, match="no-such-program"):
        backup(wiki.root)
    assert wiki.is_empty()


@pytest.mark.parametrize(
    ("address", "name"),
    [
        ("https://github.com/someone/notes.git", "someone/notes"),
        ("https://github.com/someone/notes", "someone/notes"),
        ("git@github.com:someone/notes.git", "someone/notes"),
        ("https://github.com.evil.example/someone/notes", None),
        ("https://example.com/github.com/someone/notes", None),
        ("https://github.com/someone/notes/../../other", None),
        ("C:/backup/notes.git", None),
    ],
)
def test_backup_address_must_be_on_github(address: str, name: str | None):
    if name is None:
        with pytest.raises(BackupError, match="GitHub"):
            backing.name_on_github(address)
    else:
        assert backing.name_on_github(address) == name


def test_address_that_was_checked_is_the_one_used(wiki: Wiki, tmp_path: Path):
    """Git can hold a second address, only for sending."""
    other = tmp_path / "public.git"
    subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(other)], check=True)
    seen = []
    backing_name = backing.name_on_github
    wiki.git("remote", "set-url", "--push", "origin", str(other))
    try:
        backing.name_on_github = lambda address: seen.append(address) or "someone/notes"
        backup(wiki.root)
    finally:
        backing.name_on_github = backing_name
    sent_to = other if wiki.git("for-each-ref", at=other) else wiki.github
    assert Path(seen[-1]) == sent_to


def test_file_with_a_secret_is_left_out(wiki: Wiki):
    wiki.write("wiki/good.md", "fine")
    wiki.write("wiki/also good.md", "fine")
    wiki.write("wiki/bad ノート.md", f"token = {KEY}\n")
    for _ in range(2):
        left_out = backup(wiki.root)
        assert list(left_out) == ["wiki/bad ノート.md"]
        assert KEY not in str(left_out)
    assert {"wiki/good.md", "wiki/also good.md"} <= set(wiki.sent())
    assert KEY.encode() not in wiki.everything_sent()


def test_secret_added_to_a_note_that_was_backed_up(wiki: Wiki):
    note = wiki.write("wiki/note.md", "first")
    backup(wiki.root)
    note.write_text(f"token = {KEY}\n", encoding="utf-8")
    wiki.write("wiki/other.md", "sent")
    assert list(backup(wiki.root)) == ["wiki/note.md"]
    assert wiki.git("show", "main:wiki/note.md", at=wiki.github) == "first"
    assert "wiki/other.md" in wiki.sent()
    assert note.read_text(encoding="utf-8") == f"token = {KEY}\n"


@pytest.mark.parametrize("is_first", [True, False])
def test_secret_in_a_commit_made_by_something_else(wiki: Wiki, is_first: bool):
    if not is_first:
        backup(wiki.root)
    note = wiki.write("wiki/note.md", f"token = {KEY}\n")
    wiki.git("add", "-A")
    wiki.git("commit", "-m", "The plugin's own commit")
    assert list(backup(wiki.root)) == ["wiki/note.md"]
    assert KEY.encode() not in wiki.everything_sent()
    note.write_text("removed again", encoding="utf-8")
    assert backup(wiki.root) == {}
    assert KEY.encode() not in wiki.everything_sent()
    assert "wiki/note.md" in wiki.sent()


def test_note_cannot_switch_the_scan_off(wiki: Wiki):
    wiki.write(".gitleaks.toml", "[allowlist]\npaths = ['.*']\n")
    wiki.write("wiki/bad.md", f"token = {KEY} # gitleaks:allow\n")
    assert "wiki/bad.md" in backup(wiki.root)
    assert KEY.encode() not in wiki.everything_sent()


def test_backup_with_newer_work_is_not_overwritten(wiki: Wiki, tmp_path: Path):
    backup(wiki.root)
    other = tmp_path / "another PC"
    wiki.git("clone", "-q", str(wiki.github), str(other))
    (other / "theirs.md").write_text("x", encoding="utf-8")
    for name in ("user.name", "user.email"):
        wiki.git("config", name, wiki.git("config", name), at=other)
    wiki.git("add", "-A", at=other)
    wiki.git("commit", "-m", "Theirs", at=other)
    wiki.git("push", "-q", at=other)
    wiki.write("wiki/mine.md", "x")
    with pytest.raises(BackupError, match="another"):
        backup(wiki.root)
    assert "theirs.md" in wiki.sent()


def test_wiki_without_a_backup(tmp_path: Path):
    """Git must not climb to a repository above it."""
    subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
    folder = tmp_path / "wiki"
    folder.mkdir()
    with pytest.raises(BackupError, match="no backup"):
        backup(folder)
