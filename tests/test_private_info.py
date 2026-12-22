"""Private information stays out of the repository (Project.1.2 to Project.1.5).

Sample values are joined from parts, so that this file passes the check it tests.
"""

import subprocess
from pathlib import Path

import pytest

from tools.checks.private_info import (
    Finding,
    commit_address_findings,
    history_findings,
    identity_findings,
    main,
    message_findings,
    scan_index,
    scan_text,
)

ADDRESS = "invented.person" + "@" + "mail.test"
NO_REPLY = "123+someone" + "@" + "users.noreply.github.com"
WINDOWS_PATH = "C:" + "\\Users\\" + "inventedname"


def git(root: Path, *arguments: str) -> None:
    subprocess.run(["git", "-C", str(root), *arguments], check=True, capture_output=True)


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    git(tmp_path, "init", "-b", "main")
    git(tmp_path, "config", "user.name", "Someone")
    git(tmp_path, "config", "user.email", NO_REPLY)
    git(tmp_path, "config", "core.autocrlf", "false")
    git(tmp_path, "config", "core.hooksPath", "no-hooks")
    return tmp_path


def test_email_addresses():
    text = f"first line\nwrite to {ADDRESS} today\n"
    assert scan_text("notes.md", text) == [Finding("notes.md", 2, "email address")]


@pytest.mark.parametrize(
    "allowed",
    [
        "noreply" + "@" + "anthropic.com",
        NO_REPLY,
        "a.person" + "@" + "example.com",
        "a.person" + "@" + "example.org",
        "a.person" + "@" + "example.net",
        "git" + "@" + "github.com:owner/name.git",
        "git" + "@" + "gitlab.com:owner/name.git",
        "_noreply" + "@" + "anthropic.com_",
        "wrestler@2x.png",
        "package@1.0.0-alpha.beta",
        "actions/checkout@v7.0.1",
        "npm install @scope/name@2.0.0",
    ],
)
def test_allowed_addresses(allowed: str):
    assert scan_text("notes.md", allowed) == []


@pytest.mark.parametrize(
    "text",
    [
        f"_{ADDRESS}_",
        f"__{ADDRESS}__",
        f"{ADDRESS}_backup",
        f"{ADDRESS}-old",
        f"<{ADDRESS}>",
        ADDRESS.replace("@", "%40"),
    ],
)
def test_addresses_inside_other_text(text: str):
    assert scan_text("notes.md", text) == [Finding("notes.md", 1, "email address")]


def test_address_that_only_starts_like_an_allowed_one():
    lookalike = "a.person" + "@" + "example.com.mail.test"
    assert scan_text("notes.md", lookalike) == [Finding("notes.md", 1, "email address")]


@pytest.mark.parametrize(
    "path",
    [
        WINDOWS_PATH,
        WINDOWS_PATH.lower(),
        "C:" + "\\\\Users\\\\" + "inventedname\\\\Desktop",
        "C:" + "/Users/" + "inventedname/Desktop",
        "/c" + "/Users/" + "inventedname",
        "/mnt/c" + "/Users/" + "inventedname",
        "/home/" + "inventedname/project",
        "/Users/" + "inventedname/project",
        "\\\\wsl.localhost\\Ubuntu\\home\\" + "inventedname",
        "\\\\wsl$\\Ubuntu\\home\\" + "inventedname\\x",
        "//wsl.localhost/Ubuntu/home/" + "inventedname/x",
        "/c" + "/users/" + "inventedname/x",
        "/mnt/c" + "/users/" + "inventedname/x",
        "file:///c%3A" + "/users/" + "inventedname/x",
        "C%3A%5C" + "Users%5C" + "inventedname",
        "\\Users\\" + "inventedname\\x",
        "%SystemDrive%" + "\\Users\\" + "inventedname",
        "c--" + "Users-" + "inventedname-Desktop-Projects",
    ],
)
def test_home_folder_paths(path: str):
    text = f"first line\nsee {path} for it\n"
    assert scan_text("log.txt", text) == [Finding("log.txt", 2, "home folder path")]


@pytest.mark.parametrize("name", ["<name>", "%USERNAME%", "$USER", "runner", "Public", "Default"])
def test_allowed_home_folder_names(name: str):
    for start in ("C:" + "\\Users\\", "C:" + "/Users/", "/home/"):
        assert scan_text("log.txt", f"{start}{name}/x") == []


def test_web_addresses_are_not_home_folders():
    assert scan_text("api.md", "GET https://api.example.com/users/someone") == []
    assert scan_text("api.md", "https://example.com/home/news") == []


def test_home_folder_name_that_only_starts_like_an_allowed_one():
    path = "/home/" + "runnerbean/x"
    assert scan_text("log.txt", path) == [Finding("log.txt", 1, "home folder path")]


def test_reads_staged_content(repo: Path):
    file = repo / "notes.md"
    file.write_text(ADDRESS, encoding="utf-8")
    git(repo, "add", "notes.md")
    file.write_text("clean", encoding="utf-8")
    assert scan_index(repo) == [Finding("notes.md", 1, "email address")]


def test_reads_utf16(repo: Path):
    (repo / "log.txt").write_text(f"one\n{WINDOWS_PATH}\n", encoding="utf-16")
    git(repo, "add", "log.txt")
    assert scan_index(repo) == [Finding("log.txt", 2, "home folder path")]


def test_skips_binary(repo: Path):
    (repo / "picture.bin").write_bytes(b"\x00\x01\x00" + ADDRESS.encode())
    git(repo, "add", "picture.bin")
    assert scan_index(repo) == []


def test_deleted_file_is_ignored(repo: Path):
    file = repo / "notes.md"
    file.write_text(ADDRESS, encoding="utf-8")
    git(repo, "add", "notes.md")
    git(repo, "commit", "-m", "Add")
    git(repo, "rm", "notes.md")
    assert scan_index(repo) == []


def test_file_name_with_spaces_and_accents(repo: Path):
    (repo / "ōzeki notes.md").write_text(ADDRESS, encoding="utf-8")
    git(repo, "add", ".")
    assert scan_index(repo) == [Finding("ōzeki notes.md", 1, "email address")]


def test_commit_addresses(repo: Path):
    git(repo, "commit", "--allow-empty", "-m", "One")
    assert commit_address_findings(repo) == []
    git(repo, "-c", f"user.email={ADDRESS}", "commit", "--allow-empty", "-m", "Two")
    findings = commit_address_findings(repo)
    assert len(findings) == 1
    assert "1 of 2" in findings[0]
    assert ADDRESS not in findings[0]


PROJECT_FOLDER = "c--" + "Users-" + "inventedname-x"


def test_file_names(repo: Path):
    (repo / f"{ADDRESS}.txt").write_text("clean", encoding="utf-8")
    (repo / PROJECT_FOLDER).mkdir()
    (repo / PROJECT_FOLDER / "x.txt").write_text("clean", encoding="utf-8")
    git(repo, "add", ".")
    assert sorted(found.kind for found in scan_index(repo)) == [
        "email address in the name",
        "home folder path in the name",
    ]


def test_message():
    assert message_findings("Fix the draw\n\nCo-Authored-By: A <noreply" + "@anthropic.com>") == []
    assert message_findings(f"Log from {WINDOWS_PATH}\n\nask {ADDRESS}") == [
        "commit message, line 1: home folder path",
        "commit message, line 3: email address",
    ]


def test_history_messages(repo: Path):
    git(repo, "commit", "--allow-empty", "-m", "Clean")
    assert history_findings(repo) == []
    git(repo, "commit", "--allow-empty", "-m", f"Ask {ADDRESS}")
    git(repo, "commit", "--allow-empty", "-m", "Clean again")
    findings = history_findings(repo)
    assert len(findings) == 1
    assert "message, line 1: email address" in findings[0]


def test_history_of_a_deleted_file(repo: Path):
    file = repo / "notes.md"
    file.write_text(f"one\n{ADDRESS}\n", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "Add")
    git(repo, "rm", "notes.md")
    git(repo, "commit", "-m", "Remove")
    assert scan_index(repo) == []
    assert history_findings(repo) == ["earlier version of notes.md:2: email address"]


def test_history_of_a_renamed_file(repo: Path):
    file = repo / f"{ADDRESS}.txt"
    file.write_text("clean", encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "Add")
    git(repo, "mv", file.name, "clean.txt")
    git(repo, "commit", "-m", "Rename")
    assert scan_index(repo) == []
    assert history_findings(repo) == ["earlier [private file name]: email address in the name"]


def test_history_of_a_merged_branch(repo: Path):
    git(repo, "commit", "--allow-empty", "-m", "Start")
    git(repo, "switch", "-c", "side")
    (repo / "notes.md").write_text(ADDRESS, encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", "Add")
    git(repo, "rm", "notes.md")
    git(repo, "commit", "-m", "Remove")
    git(repo, "switch", "main")
    git(repo, "merge", "--no-ff", "side", "-m", "Merge")
    assert len(history_findings(repo)) == 1


def test_identity_of_the_commit_being_made(repo: Path):
    assert identity_findings(repo) == []
    git(repo, "config", "user.email", ADDRESS)
    findings = identity_findings(repo)
    assert len(findings) == 1
    assert ADDRESS not in findings[0]


def private_repo(repo: Path) -> None:
    (repo / "notes.md").write_text(f"{ADDRESS} {WINDOWS_PATH}", encoding="utf-8")
    (repo / f"{ADDRESS}.txt").write_text(ADDRESS, encoding="utf-8")
    git(repo, "add", ".")
    git(repo, "commit", "-m", f"Ask {ADDRESS} about {WINDOWS_PATH}")


@pytest.mark.parametrize("arguments", [[], ["--staged"]])
def test_command_does_not_show_the_value(
    repo: Path, capsys: pytest.CaptureFixture[str], arguments: list[str]
):
    private_repo(repo)
    assert main(arguments, repo) == 1
    printed = "".join(capsys.readouterr())
    assert "notes.md:1: email address" in printed
    assert "notes.md:1: home folder path" in printed
    assert "[private file name]" in printed
    assert ADDRESS not in printed
    assert "inventedname" not in printed


def test_command_checks_a_message_file(repo: Path, capsys: pytest.CaptureFixture[str]):
    message = repo / "message.txt"
    message.write_text(f"Ask {ADDRESS}", encoding="utf-8")
    assert main(["--message", str(message)], repo) == 1
    assert ADDRESS not in capsys.readouterr().out
    message.write_text("Fix the draw", encoding="utf-8")
    assert main(["--message", str(message)], repo) == 0


def test_command_output_is_plain_ascii(repo: Path, capsys: pytest.CaptureFixture[str]):
    (repo / "ōzeki.txt").write_text(ADDRESS, encoding="utf-8")
    git(repo, "add", ".")
    assert main(["--staged"], repo) == 1
    assert capsys.readouterr().out.isascii()
