"""Private information stays out of the repository (Project.1.2 to Project.1.4).

Sample values are joined from parts, so that this file passes the check it tests.
"""

import subprocess
from pathlib import Path

import pytest

from tools.checks.private_info import (
    Finding,
    commit_address_findings,
    main,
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
        "actions/checkout@v7.0.1",
        "npm install @scope/name@2.0.0",
    ],
)
def test_allowed_addresses(allowed: str):
    assert scan_text("notes.md", allowed) == []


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
    ],
)
def test_home_folder_paths(path: str):
    text = f"first line\nsee {path} for it\n"
    assert scan_text("log.txt", text) == [Finding("log.txt", 2, "home folder path")]


@pytest.mark.parametrize("name", ["<name>", "%USERNAME%", "$USER", "runner", "Public", "Default"])
def test_allowed_home_folder_names(name: str):
    for start in ("C:" + "\\Users\\", "C:" + "/Users/", "/home/"):
        assert scan_text("log.txt", f"{start}{name}/x") == []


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


def test_command_does_not_show_the_value(repo: Path, capsys: pytest.CaptureFixture[str]):
    (repo / "notes.md").write_text(f"{ADDRESS} {WINDOWS_PATH}", encoding="utf-8")
    git(repo, "add", "notes.md")
    git(repo, "commit", "-m", "Add")
    assert main(repo) == 1
    printed = "".join(capsys.readouterr())
    assert "notes.md:1: email address" in printed
    assert "notes.md:1: home folder path" in printed
    assert ADDRESS not in printed
    assert "inventedname" not in printed
