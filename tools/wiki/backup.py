"""Backs up the owner's files to a private repository, and never a file that holds a secret."""

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from tools.wiki import GENERATED

GH = ["gh"]
GITLEAKS = ["gitleaks"]
LIMIT = 50 * 1024 * 1024  # bytes; GitHub warns above this, and refuses twice as much
FOUND = 9  # gitleaks also ends with 1 when it fails, so a finding gets its own number
ON_GITHUB = re.compile(r"(?:https://github\.com/|git@github\.com:)([\w.-]+/[\w.-]+?)(?:\.git)?/?")
# What can be made again, and what only says which windows are open.
LEFT_OUT = [f"/{GENERATED}/", "/.vault-meta/", "/.obsidian/workspace*.json", "/.trash/"]
SETTINGS = {
    "core.autocrlf": "false",  # files come back exactly as they were
    "core.safecrlf": "false",
    "core.excludesFile": "",  # rules for other projects on this PC
    "core.hooksPath": os.devnull,
    "core.longpaths": "true",
    "commit.gpgsign": "false",
}


class BackupError(RuntimeError):
    """The backup was stopped. Nothing was sent."""


def _run(command: list[str], folder: Path, limit: int = 60, stdin: bytes = b"") -> str:
    done = _try(command, folder, limit, stdin)
    if done.returncode:
        raise BackupError(_reason(done))
    return done.stdout.decode("utf-8", "surrogateescape")


def _try(
    command: list[str], folder: Path, limit: int = 60, stdin: bytes = b""
) -> subprocess.CompletedProcess[bytes]:
    # Names are taken as they are, so "[draft].md" is not read as a pattern.
    environment = os.environ | {"GIT_LITERAL_PATHSPECS": "1", "GIT_TERMINAL_PROMPT": "0"}
    try:
        return subprocess.run(
            command, cwd=folder, env=environment, input=stdin, capture_output=True, timeout=limit
        )
    except FileNotFoundError:
        raise BackupError(f"the program {command[0]} is not installed") from None
    except subprocess.TimeoutExpired:
        raise BackupError(f"{command[0]} took more than {limit} s") from None


def _reason(done: subprocess.CompletedProcess[bytes]) -> str:
    lines = (done.stderr or done.stdout).decode("utf-8", "replace").strip().splitlines()
    return lines[-1] if lines else "no reason was given"


def name_on_github(address: str) -> str:
    found = ON_GITHUB.fullmatch(address)
    if found is None:
        raise BackupError(f"the backup address {address} is not a repository on GitHub")
    return found[1]


def _check_private(name: str, wiki: Path) -> None:
    done = _try([*GH, "api", f"repos/{name}", "--jq", ".private"], wiki)
    if done.returncode:
        raise BackupError(f"GitHub did not say whether {name} is private: {_reason(done)}")
    if done.stdout.strip() != b"true":
        raise BackupError(f"GitHub does not report {name} as private")


class _Repository:
    def __init__(self, wiki: Path):
        self.wiki = wiki
        settings = [part for name, one in SETTINGS.items() for part in ("-c", f"{name}={one}")]
        # Naming the folder keeps git from using a repository above the wiki.
        self._git = ["git", *settings, f"--git-dir={wiki / '.git'}", f"--work-tree={wiki}"]
        if not (wiki / ".git").is_dir():
            raise BackupError("no backup is set up for this wiki")

    def git(self, *arguments: str, limit: int = 60, stdin: bytes = b"") -> str:
        return _run([*self._git, *arguments], self.wiki, limit, stdin)

    def succeeds(self, *arguments: str) -> bool:
        return _try([*self._git, *arguments], self.wiki).returncode == 0

    def names(self, *arguments: str) -> list[str]:
        return list(dict.fromkeys(filter(None, self.git(*arguments).split("\0"))))

    def not_staged(self) -> list[str]:
        kinds = ("--others", "--modified", "--deleted")
        return self.names("ls-files", "-z", *kinds, "--exclude-standard")

    @property
    def has_commit(self) -> bool:
        return self.succeeds("rev-parse", "--verify", "--quiet", "HEAD")

    def start_from_the_backup(self, address: str) -> None:
        """Moves back to what the backup holds, and keeps everything since then staged.

        Another program may have committed a secret, and sending its commits would send that.
        """
        listing = self.git("ls-remote", address, "refs/heads/main")
        if not listing:
            if self.has_commit:
                self.git("update-ref", "-d", "HEAD")
            return
        held = listing.split()[0]
        if not self.succeeds("merge-base", "--is-ancestor", held, "HEAD"):
            raise BackupError("the backup holds work from another copy of this wiki")
        self.git("reset", "--quiet", "--soft", held)

    def stage(self) -> dict[str, str]:
        """Gives the files that could not be staged, each with the reason."""
        left_out, wanted = {}, []
        for name in self.not_staged():
            file = self.wiki / name
            if name.endswith("/"):
                left_out[name] = "it is a repository of its own"
            elif file.is_file() and file.stat().st_size > LIMIT:
                left_out[name] = "it is over 50 MB"
            else:
                wanted.append(name)
        if wanted:
            names = b"\0".join(os.fsencode(name) for name in wanted)
            command = ("add", "--all", "--ignore-errors", "--pathspec-from-file=-")
            whole = [*self._git, *command, "--pathspec-file-nul"]
            done = _try(whole, self.wiki, 600, names)
            missed = set(self.not_staged()) & set(wanted)
            if done.returncode and not missed:
                raise BackupError(_reason(done))
            left_out |= dict.fromkeys(missed, "it could not be read, or was being changed")
        return left_out

    def staged(self) -> list[str]:
        return self.names("diff", "--cached", "--name-only", "-z", "--no-renames")

    def take_out(self, names: list[str]) -> None:
        for name in names:
            if self.has_commit:
                self.git("reset", "--quiet", "--", name)
            else:
                self.git("rm", "--quiet", "--cached", "--", name)

    def secrets(self) -> dict[str, str]:
        """Scans every staged file whole, as it would be sent."""
        listing = self.names("diff", "--cached", "--name-only", "-z", "--diff-filter=d")
        if not listing:
            return {}
        with tempfile.TemporaryDirectory(prefix="wiki-scan-", ignore_cleanup_errors=True) as place:
            # One folder down, so that a file in the wiki cannot change the scanner's settings.
            files = Path(place) / "files"
            names = b"\0".join(os.fsencode(name) for name in listing)
            prefix = f"--prefix={files.as_posix()}/"
            self.git("checkout-index", "-z", "--stdin", prefix, limit=600, stdin=names)
            report = Path(place) / "report.json"
            command = [*GITLEAKS, "dir", "--no-banner", "--redact", "--ignore-gitleaks-allow"]
            command += ["--max-archive-depth=3", f"--exit-code={FOUND}", "--report-format=json"]
            done = _try([*command, f"--report-path={report}", "."], Path(place), 600)
            if done.returncode not in (0, FOUND) or not report.exists():
                raise BackupError(f"the secret scan failed: {_reason(done)}")
            findings = json.loads(report.read_text(encoding="utf-8")) or []
        found = {}
        for one in findings:
            path = one["File"].replace("\\", "/").partition("!")[0]
            name = path.removeprefix("./").removeprefix("files/")
            if name not in listing:
                raise BackupError(f"the secret scan found something in an unknown file, {name}")
            found.setdefault(name, f"it holds a secret ({one['RuleID']}, line {one['StartLine']})")
        if done.returncode == FOUND and not found:
            raise BackupError("the secret scan found something but did not say where")
        return found


def backup(wiki: Path) -> dict[str, str]:
    """Gives the files that were left out, each with the reason."""
    repository = _Repository(wiki)
    address = repository.git("remote", "get-url", "--push", "origin").strip()
    name = name_on_github(address)
    _check_private(name, wiki)
    rules = wiki / ".git/info/exclude"
    rules.parent.mkdir(exist_ok=True)
    rules.write_text("\n".join(LEFT_OUT) + "\n", encoding="utf-8", newline="\n")

    repository.start_from_the_backup(address)
    left_out = repository.stage()
    secrets = repository.secrets()
    repository.take_out(list(secrets))
    if repository.staged():
        repository.git("commit", "--quiet", "--no-verify", "-m", "Back up the wiki")
        _check_private(name, wiki)  # the scan may have taken minutes
        repository.git("push", "--quiet", address, "HEAD:refs/heads/main", limit=1800)
    return dict(sorted((left_out | secrets).items()))
