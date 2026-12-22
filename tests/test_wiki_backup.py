"""The owner's files are backed up, privately and without secrets (Project.6.7 to 6.9)."""

import gzip
import io
import os
import socket
import subprocess
import sys
import tarfile
import time
import zipfile
from pathlib import Path

import pytest

from tests.wiki_project import link
from tools.wiki import backup as backing
from tools.wiki.backup import BackupError, backup, connect

KEY = "gh" + "p_" + "x7Kq2Lm9Rt4Wv8Zb3Nc6Yd1Hf5Jg0Ps2Aa4E"
NOTE = f"token = {KEY}\n"
ALONE = "AK" + "IA" + "Z7QK3MX5RT2VW6NB"  # found only if no letter or number touches it
MB = 1024 * 1024
GITLEAKS = list(backing.GITLEAKS)


class Wiki:
    def __init__(self, folder: Path):
        self.root = folder / "a wiki"
        self.github = folder / "notes.git"
        self.write("wiki/index.md", "# Notes\r\n")
        self.empty_github()

    def empty_github(self) -> None:
        command = ["git", "init", "-q", "--bare", "-b", "main", str(self.github)]
        subprocess.run(command, check=True)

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
        """Every file in the newest version of the backup."""
        listing = self.git("ls-tree", "-r", "-z", "--name-only", "main", at=self.github)
        return sorted(filter(None, listing.split("\0")))

    def everything_sent(self) -> bytes:
        """Every object in the backup, in every version."""
        command = ["git", "-C", str(self.github), "cat-file", "--batch-all-objects", "--batch"]
        return subprocess.run(command, check=True, capture_output=True).stdout

    def content(self, path: str) -> bytes:
        command = ["git", "-C", str(self.github), "cat-file", "blob", f"main:{path}"]
        return subprocess.run(command, check=True, capture_output=True).stdout

    def is_empty(self) -> bool:
        return not self.git("for-each-ref", at=self.github)


@pytest.fixture
def wiki(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Wiki:
    wiki = Wiki(tmp_path)
    connect(wiki.root, "someone/notes")
    monkeypatch.setattr(backing, "address_of", lambda name: str(wiki.github))
    stand_in(monkeypatch, tmp_path, "GH", "print('true')")
    return wiki


def stand_in(monkeypatch: pytest.MonkeyPatch, folder: Path, program: str, code: str) -> None:
    file = folder / f"{program}.py"
    file.write_text(f"import subprocess, sys\n{code}\n", encoding="utf-8")
    monkeypatch.setattr(backing, program, [sys.executable, str(file)])


def zipped(name: str, content: bytes) -> bytes:
    file = io.BytesIO()
    with zipfile.ZipFile(file, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(name, content)
    return file.getvalue()


def tarred(name: str, content: bytes) -> bytes:
    file = io.BytesIO()
    with tarfile.open(fileobj=file, mode="w:gz") as archive:
        member = tarfile.TarInfo(name)
        member.size = len(content)
        archive.addfile(member, io.BytesIO(content))
    return file.getvalue()


# Everything the owner has is sent, or named


def test_backup_holds_the_owners_files(wiki: Wiki, tmp_path: Path):
    mine = {
        "wiki/decisions/Ünïcode ノート 🙂.md": b"# Why\r\nBecause.\n",
        ".raw/source.html": b"<p>saved</p>",
        "data/bouts.csv": b"a,b\r\n1,2\r\n",
        "data/[odd] name!.bin": bytes(range(256)) * 10,
        "data/book.xlsx": zipped("sheet.xml", b"<a/>"),
        "inbox/later.txt": b"",
    }
    for path, text in mine.items():
        wiki.write(path, text)
    wiki.write("generated/Home.md", "made")
    wiki.write("generated/My note.md", "mine")
    wiki.write(".vault-meta/run.json", "{}")
    wiki.write(".obsidian/workspace.json", "{}")
    wiki.write(".obsidian/app.json", "{}")
    wiki.write(".obsidian/workspaces.json", "{}")
    assert backup(wiki.root, {"generated/Home.md"}) == {}
    copy = tmp_path / "copied back"
    wiki.git("clone", "-q", "-c", "core.autocrlf=false", str(wiki.github), str(copy))
    for path, text in mine.items():
        assert (copy / path).read_bytes() == text
    assert (copy / "wiki/index.md").read_bytes() == b"# Notes\r\n"
    others = {".obsidian/app.json", ".obsidian/workspaces.json", "generated/My note.md"}
    assert set(wiki.sent()) == {*mine, *others, "wiki/index.md"}


def test_git_rules_in_the_wiki_change_nothing(wiki: Wiki):
    """Downloaded data often brings rules that would hide files or swap them for pointers."""
    wiki.write("data/set/.gitignore", "*.csv\n*\n")
    wiki.write("data/set/.gitattributes", "*.csv filter=lfs diff=lfs -text\n*.txt text eol=lf\n")
    wiki.write("data/set/bouts.csv", "a,b\r\n")
    wiki.write("data/set/read me.txt", "a\r\n")
    assert backup(wiki.root) == {}
    assert wiki.content("data/set/bouts.csv") == b"a,b\r\n"
    assert wiki.content("data/set/read me.txt") == b"a\r\n"


def test_wikis_own_repository_is_left_alone(wiki: Wiki):
    """The plugin can keep its own history there."""
    wiki.git("init", "-q", "-b", "main")
    wiki.write(".git/info/exclude", "/private/\n")
    wiki.write(".git/index.lock", "")  # left by a program that stopped
    before = {one: one.read_bytes() for one in (wiki.root / ".git").rglob("*") if one.is_file()}
    assert backup(wiki.root) == {}
    after = {one: one.read_bytes() for one in (wiki.root / ".git").rglob("*") if one.is_file()}
    assert after == before
    assert not any(path.startswith(".git/") for path in wiki.sent())


def test_repository_inside_the_wiki(wiki: Wiki):
    wiki.write("data/copied/notes.txt", "a")
    wiki.git("init", "-q", at=wiki.root / "data/copied")
    assert list(backup(wiki.root)) == ["data/copied/.git"]
    assert "data/copied/notes.txt" in wiki.sent()


def test_first_backup(wiki: Wiki):
    assert wiki.is_empty()
    assert backup(wiki.root) == {}
    assert wiki.sent() == ["wiki/index.md"]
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


def test_large_file_is_listed(wiki: Wiki):
    with wiki.write("data/huge.bin", b"").open("r+b") as file:
        file.truncate(60 * MB)
    wiki.write("data/small.bin", b"1")
    for _ in range(2):
        left_out = backup(wiki.root)
        assert list(left_out) == ["data/huge.bin"]
        assert "50 MB" in left_out["data/huge.bin"]
    assert "data/small.bin" in wiki.sent()


def test_names_that_usually_hold_secrets_are_listed(wiki: Wiki):
    for name in (".env", "data/song.key", "data/a.PEM"):
        wiki.write(name, "x")
    assert sorted(backup(wiki.root)) == [".env", "data/a.PEM", "data/song.key"]


def test_unreadable_file_is_listed_and_kept(wiki: Wiki, monkeypatch: pytest.MonkeyPatch):
    """Its older version stays in the backup, as it was not deleted."""
    wiki.write("wiki/locked.md", "first")
    wiki.write("data/closed/a.txt", "first")
    backup(wiki.root)
    real_read, real_scan = Path.read_bytes, os.scandir

    def read(self: Path) -> bytes:
        if self.name == "locked.md":
            raise PermissionError("in use")
        return real_read(self)

    def scan(path):
        if str(path).endswith("closed"):
            raise PermissionError("denied")
        return real_scan(path)

    monkeypatch.setattr(Path, "read_bytes", read)
    monkeypatch.setattr(os, "scandir", scan)
    wiki.write("wiki/other.md", "sent")
    assert list(backup(wiki.root)) == ["data/closed/", "wiki/locked.md"]
    assert {"data/closed/a.txt", "wiki/locked.md", "wiki/other.md"} <= set(wiki.sent())


def deep(folder: Path) -> str:
    """The same place, in the only form in which Windows takes a long or unusual name."""
    return f"\\\\?\\{folder.resolve()}" if os.name == "nt" else str(folder)


def test_long_and_unusual_names(wiki: Wiki):
    """Windows says that such a file does not exist, unless it is asked in another way."""
    long = "/".join(["data", *["a long folder name " + "x" * 40] * 5, "note.md"])
    names = [long, "data/ends with a dot.", "data/nul"]
    if os.name != "nt":
        names.append("data/back\\slash.md")
    for name in names:
        place = os.path.join(deep(wiki.root), *name.split("/"))
        os.makedirs(os.path.dirname(place), exist_ok=True)
        with open(place, "w") as file:
            file.write("x")
    left_out = backup(wiki.root)
    assert set(names) <= {*wiki.sent(), *left_out}
    assert long in wiki.sent()
    for name in names:
        os.unlink(os.path.join(deep(wiki.root), *name.split("/")))


def test_names_that_git_cannot_hold_are_listed(wiki: Wiki):
    wiki.write("data/copied/.git", "gitdir: elsewhere")
    wiki.write("data/git~1", "x")
    names = {"data/copied/.git", "data/git~1"}
    if os.name == "nt":
        (wiki.root / "data/half \ud800.md").write_text("x")
        names.add("data/half ?.md")
    assert set(backup(wiki.root)) == names
    commit = wiki.git("rev-parse", "main", at=wiki.github)
    assert set(backup(wiki.root)) == names
    assert wiki.git("rev-parse", "main", at=wiki.github) == commit  # nothing new to send


def test_folder_that_became_a_link_keeps_its_last_version(wiki: Wiki, tmp_path: Path):
    wiki.write("data/x.csv", "first")
    backup(wiki.root)
    (wiki.root / "data").rename(tmp_path / "moved")
    link(wiki.root / "data", tmp_path / "moved")
    assert list(backup(wiki.root)) == ["data"]
    assert wiki.content("data/x.csv") == b"first"


def test_link_is_listed_and_not_followed(wiki: Wiki, tmp_path: Path):
    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "private.txt").write_text("not part of the wiki", encoding="utf-8")
    place = wiki.root / "data/linked"
    place.parent.mkdir()
    link(place, outside)
    assert list(backup(wiki.root)) == ["data/linked"]
    assert wiki.sent() == ["wiki/index.md"]


# Only to a private repository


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
    stand_in(monkeypatch, tmp_path, "GH", code)
    with pytest.raises(BackupError, match="private"):
        backup(wiki.root)
    assert wiki.is_empty()


def test_repository_made_public_during_the_scan(
    wiki: Wiki, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    log = (tmp_path / "asked").as_posix()
    code = f"import os\nprint('false' if os.path.exists('{log}') else 'true')\nopen('{log}', 'w')"
    stand_in(monkeypatch, tmp_path, "GH", code)
    with pytest.raises(BackupError, match="private"):
        backup(wiki.root)
    assert wiki.is_empty()


@pytest.mark.parametrize(
    "name", ["notes", "a/b/c", "a/..", "https://github.com/a/b", "a/b?x", "-a/b", "a b/c", ""]
)
def test_backup_name_must_be_plain(tmp_path: Path, name: str):
    with pytest.raises(BackupError, match="OWNER/NAME"):
        connect(tmp_path, name)


def test_address_is_made_from_the_name_that_was_checked():
    assert backing.address_of("someone/notes") == "https://github.com/someone/notes.git"


@pytest.mark.parametrize("rule", ["insteadOf", "pushInsteadOf", "pushurl"])
def test_git_settings_on_this_pc_do_not_change_the_address(
    wiki: Wiki, monkeypatch: pytest.MonkeyPatch, tmp_path: Path, rule: str
):
    home, elsewhere = tmp_path / "home", tmp_path / "elsewhere.git"
    home.mkdir()
    subprocess.run(["git", "init", "-q", "--bare", str(elsewhere)], check=True)
    ours, theirs = (str(one).replace("\\", "\\\\") for one in (wiki.github, elsewhere))
    part = f'[remote "{ours}"]' if rule == "pushurl" else f'[url "{theirs}"]'
    value = theirs if rule == "pushurl" else ours
    rules = f'{part}\n\t{rule} = "{value}"\n[init]\n\tdefaultObjectFormat = sha256\n'
    (home / ".gitconfig").write_text(rules, encoding="utf-8")
    monkeypatch.setenv("HOME", str(home))
    connect(wiki.root, "someone/notes")
    assert backup(wiki.root) == {}
    monkeypatch.undo()
    assert not wiki.git("for-each-ref", at=elsewhere)
    assert wiki.sent() == ["wiki/index.md"]


def test_backup_with_other_work_is_not_overwritten(wiki: Wiki, tmp_path: Path):
    backup(wiki.root)
    other = tmp_path / "another PC"
    wiki.git("clone", "-q", str(wiki.github), str(other))
    (other / "theirs.md").write_text("x", encoding="utf-8")
    who = ("-c", "user.name=x", "-c", "user.email=x")
    wiki.git("add", "-A", at=other)
    wiki.git(*who, "commit", "-m", "Theirs", at=other)
    wiki.git("push", "-q", at=other)
    wiki.write("wiki/mine.md", "x")
    with pytest.raises(BackupError, match="other"):
        backup(wiki.root)
    assert "theirs.md" in wiki.sent()


def test_emptied_repository_gets_the_whole_history_again(wiki: Wiki, tmp_path: Path):
    note = wiki.write("wiki/old.md", "worth keeping")
    backup(wiki.root)
    note.unlink()
    backup(wiki.root)
    wiki.github.rename(tmp_path / "lost.git")
    wiki.empty_github()
    wiki.write("wiki/new.md", "x")
    backup(wiki.root)
    assert wiki.git("show", "main~2:wiki/old.md", at=wiki.github) == "worth keeping"


def test_stop_between_sending_and_recording(wiki: Wiki, monkeypatch: pytest.MonkeyPatch):
    real = backing._Store.record

    def stop(self, commit):
        raise KeyboardInterrupt

    monkeypatch.setattr(backing._Store, "record", stop)
    with pytest.raises(KeyboardInterrupt):
        backup(wiki.root)
    monkeypatch.setattr(backing._Store, "record", real)
    wiki.write("wiki/next.md", "x")
    assert backup(wiki.root) == {}
    assert "wiki/next.md" in wiki.sent()


def test_wiki_without_a_backup(tmp_path: Path):
    with pytest.raises(BackupError, match="no backup"):
        backup(tmp_path)


# Never with a secret


def test_file_with_a_secret_is_left_out(wiki: Wiki):
    wiki.write("wiki/good.md", "fine")
    wiki.write("wiki/also good.md", "fine")
    wiki.write("wiki/bad ノート.md", NOTE)
    for _ in range(2):
        left_out = backup(wiki.root)
        assert list(left_out) == ["wiki/bad ノート.md"]
        assert "secret" in left_out["wiki/bad ノート.md"]
        assert KEY not in str(left_out)
    assert {"wiki/good.md", "wiki/also good.md"} <= set(wiki.sent())
    assert KEY.encode() not in wiki.everything_sent()


def test_secret_added_to_a_note_that_was_backed_up(wiki: Wiki):
    note = wiki.write("wiki/note.md", "first")
    backup(wiki.root)
    note.write_text(NOTE, encoding="utf-8")
    wiki.write("wiki/other.md", "sent")
    assert list(backup(wiki.root)) == ["wiki/note.md"]
    assert wiki.content("wiki/note.md") == b"first"
    assert "wiki/other.md" in wiki.sent()
    assert note.read_text(encoding="utf-8") == NOTE


BY_NAME = '<add key="Password" value="Tr0ub4dor&3xyz" />'  # found only by the file's name
HIDDEN = {
    **{f"data/a.{kind}": NOTE for kind in ("svg", "pdf", "png", "bin", "exe", "ttf", "sqlite")},
    **{name: NOTE for name in ("package-lock.json", "go.sum", "gitleaks.toml", ".gitleaks.toml")},
    "data/node_modules/a.js": NOTE,
    "wiki/allowed.md": f"{NOTE.strip()} # gitleaks:allow\n",
    "data/real.pdf": b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n1 0 obj\n" + NOTE.encode(),
    "data/real.sqlite": b"SQLite format 3\0\x10\0\1\1" + NOTE.encode() + b"\0\1\2",
    "data/little.txt": NOTE.encode("utf-16-le"),
    "data/big.txt": NOTE.encode("utf-16-be"),
    "data/marked.txt": NOTE.encode("utf-16"),
    "data/a.docx": zipped("word/document.xml", NOTE.encode()),
    "data/a.zip": zipped("a.txt", NOTE.encode()),
    "data/no ending": zipped("a.txt", NOTE.encode()),
    "data/a.tgz": tarred("a.txt", NOTE.encode()),
    "data/a.gz": gzip.compress(NOTE.encode()),
    "data/nested.zip": zipped("b.xlsx", zipped("a.txt", NOTE.encode())),
    "data/wide.zip": zipped("a.txt", NOTE.encode("utf-16")),
    "data/kana.txt": f"メモ{ALONE}メモ".encode("utf-16-le"),
    "data/kana big.txt": f"メモ{ALONE}メモ".encode("utf-16-be"),
    "data/inside.bin": b"\x01\xff\xfe" + f"メモ{ALONE}メモ".encode("utf-16-le") + b"\0\xff\x02",
    "data/four.txt": NOTE.encode("utf-32"),
    "data/wide/nuget.config": BY_NAME.encode("utf-16"),
    "data/program.exe": b"MZ" + bytes(9000) + zipped("a.txt", NOTE.encode()),
    "data/two.zip": zipped("a.txt", NOTE.encode()) + zipped("b.txt", b"x"),
    "data/tail.gz": gzip.compress(NOTE.encode()) + b"extra",
    "data/two.gz": gzip.compress(b"x") + gzip.compress(NOTE.encode()),
    "data/late.zip": zipped("a.txt", NOTE.encode())[:-30],
    "data/keys!old": NOTE,
    "wiki/Wow! key.md": NOTE,
    "data/nuget.config": BY_NAME,
}


def test_secret_in_any_kind_of_file(wiki: Wiki):
    """The scanner passes over many of these unless it is made to look."""
    for path, content in HIDDEN.items():
        wiki.write(path, content)
    wiki.write("data/keys", "harmless")
    wiki.write("data/broken.zip", zipped("a.txt", b"x")[:-9])
    wiki.write("data/harmless.docx", zipped("word/document.xml", b"<a/>"))
    assert set(backup(wiki.root)) == set(HIDDEN)
    sent = {"data/keys", "data/broken.zip", "data/harmless.docx", "wiki/index.md"}
    assert set(wiki.sent()) == sent


def test_secret_in_any_part_of_a_large_file(wiki: Wiki):
    """The scanner reads a large file in parts, and passes over a secret that is cut in two."""
    places = [*range(99_900, 100_060, 40), *range(124_900, 125_060, 20)]
    names = set()
    for place in places:
        for kind, start in (("line", b"a" * place + b" "), ("rows", b"a row\n" * (place // 6))):
            name = f"data/{kind} {place}.txt"
            names.add(name)
            wiki.write(name, start + NOTE.encode() + b" b" * 40_000)
    wiki.write("data/harmless.txt", b"a row\n" * 40_000)
    assert set(backup(wiki.root)) == names


LOCKED = bytearray(zipped("a.txt", NOTE.encode()))
LOCKED[6] |= 1  # says that it needs a password
OTHER_KIND = bytearray(zipped("a.txt", NOTE.encode()))
OTHER_KIND[8] = 9  # says that it is packed in a way that Python cannot read
UNREADABLE = {
    "data/a.7z": b"7z\xbc\xaf\x27\x1c" + bytes(50),
    "data/installer.exe": b"MZ" + bytes(5000) + b"7z\xbc\xaf\x27\x1c" + bytes(50),
    "data/a.rar": b"Rar!\x1a\x07\x01\0" + bytes(50),
    "data/a.tar.zst": b"\x28\xb5\x2f\xfd" + bytes(50),
    "data/a.br": b"\x0b\x02\x80",
    "data/locked.zip": bytes(LOCKED),
    "data/other kind.zip": bytes(OTHER_KIND),
    "data/locked.docx": b"\xd0\xcf\x11\xe0" + "EncryptedPackage".encode("utf-16-le"),
    "data/cut.gz": gzip.compress(os.urandom(2000))[:-900],
    "data/cut.docx": zipped("a.xml", os.urandom(2000))[:900],
    "data/cut.tar": gzip.decompress(tarred("a.txt", bytes(3000)))[:1200],
    "data/damaged.bz2": b"BZh9" + bytes(50),
}


def test_file_that_cannot_be_read_is_not_taken_for_clean(wiki: Wiki):
    content: bytes = b"x"
    for _ in range(7):
        content = zipped("in.zip", content)
    wiki.write("data/deep.zip", content)
    for path, one in UNREADABLE.items():
        wiki.write(path, one)
    left_out = backup(wiki.root)
    assert set(left_out) == {*UNREADABLE, "data/deep.zip"}
    assert not any("holds a secret" in reason for reason in left_out.values())


def test_archive_that_is_too_big_does_not_touch_the_others(wiki: Wiki):
    many = io.BytesIO()
    with zipfile.ZipFile(many, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("first.txt", NOTE)
        for number in range(5100):
            archive.writestr(str(number), b"")
    wiki.write("data/many.zip", many.getvalue())
    assert list(backup(wiki.root)) == ["data/many.zip"]  # the last one that is looked at
    wiki.write("zz.md", "harmless")
    assert list(backup(wiki.root)) == ["data/many.zip"]
    assert "zz.md" in wiki.sent()


def test_time_limit_is_kept(wiki: Wiki):
    """Git starts another program for the connection, which must stop too."""
    with socket.create_server(("127.0.0.1", 0)) as silent:
        address = f"http://127.0.0.1:{silent.getsockname()[1]}/a.git"
        began = time.monotonic()
        with pytest.raises(BackupError, match="2 s"):
            backing._run(["git", "ls-remote", address], wiki.root, 2)
        assert time.monotonic() - began < 8


def test_archive_that_is_too_big_to_scan(wiki: Wiki, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(backing, "UNPACKED_LIMIT", MB)
    wiki.write("data/bomb.zip", zipped("a.txt", bytes(3 * MB)))
    many = io.BytesIO()
    with zipfile.ZipFile(many, "w") as archive:
        for number in range(6000):
            archive.writestr(str(number), b"")
    wiki.write("data/many.zip", many.getvalue())
    left_out = backup(wiki.root)
    assert "too much" in left_out["data/bomb.zip"]
    assert "too much" in left_out["data/many.zip"]


def test_unreadable_wiki_does_not_empty_the_backup(wiki: Wiki, monkeypatch: pytest.MonkeyPatch):
    backup(wiki.root)
    real = os.scandir

    def scan(path):
        if str(path).endswith(wiki.root.name):
            raise PermissionError("denied")
        return real(path)

    monkeypatch.setattr(os, "scandir", scan)
    with pytest.raises(BackupError, match="could not be read"):
        backup(wiki.root)
    assert wiki.sent() == ["wiki/index.md"]


def test_change_during_the_scan_is_not_sent(
    wiki: Wiki, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    """What is sent is what was scanned."""
    wiki.git("init", "-q", "-b", "main")
    note, late = wiki.write("wiki/note.md", "first"), wiki.root / "wiki/late.md"
    code = f"""
done = subprocess.run({GITLEAKS!r} + sys.argv[1:])
for path in ({str(note)!r}, {str(late)!r}):
    open(path, "w").write({NOTE!r})
subprocess.run(["git", "-C", {str(wiki.root)!r}, "add", "-A"], check=True)
who = ["-c", "user.name=x", "-c", "user.email=x"]
subprocess.run(["git", "-C", {str(wiki.root)!r}, *who, "commit", "-qm", "x"], check=True)
sys.exit(done.returncode)"""
    stand_in(monkeypatch, tmp_path, "GITLEAKS", code)
    backup(wiki.root)
    assert wiki.content("wiki/note.md") == b"first"
    assert KEY.encode() not in wiki.everything_sent()


def test_settings_on_this_pc_do_not_weaken_the_scan(
    wiki: Wiki, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    empty = tmp_path / "no rules.toml"
    empty.write_text("title = 'none'\n", encoding="utf-8")
    monkeypatch.setenv("GITLEAKS_CONFIG", str(empty))
    monkeypatch.setenv("GITLEAKS_CONFIG_TOML", "title = 'none'")
    monkeypatch.setenv("GIT_INDEX_FILE", str(tmp_path / "index"))
    monkeypatch.setenv("GIT_DIR", str(tmp_path / "elsewhere"))
    wiki.write("wiki/bad.md", NOTE)
    assert list(backup(wiki.root)) == ["wiki/bad.md"]


REPORT = """
place = next(one for one in sys.argv if "report-path" in one).split("=", 1)[1]
open(place, "w").write("{}")
sys.exit(9)"""


@pytest.mark.parametrize(
    "code",
    [
        "sys.exit(1)",
        "sys.exit(0)",
        REPORT.format("[]"),
        REPORT.format("{"),
    ],
)
def test_scan_that_did_not_work_stops_the_backup(
    wiki: Wiki, monkeypatch: pytest.MonkeyPatch, tmp_path: Path, code: str
):
    """Every scan includes an invented key, so one that finds nothing is not believed."""
    stand_in(monkeypatch, tmp_path, "GITLEAKS", code)
    with pytest.raises(BackupError, match="scan"):
        backup(wiki.root)
    assert wiki.is_empty()


def test_missing_program_is_told(wiki: Wiki, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(backing, "GITLEAKS", ["no-such-program"])
    with pytest.raises(BackupError, match="no-such-program"):
        backup(wiki.root)
    assert wiki.is_empty()
