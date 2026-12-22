# Proposal

Ticket: #5

## Why

Research, decisions and gathered data have no home yet, and they may not go in this public repository. Requirements and documents are readable only as files or in a terminal. One local Obsidian wiki gives the owner a single place to browse all of it, and it is best in place before game research starts.

## What Changes

- Create the wiki in the owner's Documents folder, outside this repository, with the installed `claude-obsidian` plugin.

  | Folder | Holds | Written by |
  |---|---|---|
  | `wiki/` | Research with its sources, and decisions with their reasons | The owner, and agents through the plugin |
  | `inbox/`, `.raw/` | Material waiting to be read, and saved sources | The same |
  | `data/` | Gathered data | The same |
  | `generated/` | Copies made from this repository | The update only |

- Fill `generated/` from GitHub's `main`, so that unapproved text never appears:
  - a home page, with links to everything else and to the board;
  - a page for each requirement, laid out like the owner's reference card, with links to its parents and children;
  - a table of all requirements that can be sorted and filtered;
  - a copy of each project document.
- Update these pages in the background after each git event that already refreshes the graph, and when an agent session starts. A merge made on GitHub's website therefore appears at the next of those moments, or at once with `update`.
- Back up the rest of the wiki to a new private repository, `sumo-manager-wiki`, in the same run. GitHub Actions is switched off there, so it uses none of the monthly allowance.
- Add a command with three parts:

  | Command | Does |
  |---|---|
  | `setup FOLDER --backup OWNER/NAME` | Connects this repository to a wiki on this PC, and the wiki to its backup |
  | `update` | Updates the pages and the backup now |
  | `status` | Says where the wiki is, and how the last update and backup went |

- Tell agents where research and decisions go.
- Move the foundation design document and the owner's reference image into the wiki. The document's copy in this folder, which git ignores, is removed once the two are shown to match.

**Not included:** publishing the wiki, research about the game (#6), test results on the pages, and changes to the plugin. Test results stay in `tools.req`, because they belong to the files on this PC and not to `main`.

**High criticality requirements for the owner's approval:**

| ID | Requirement |
|---|---|
| Project.6.8 | The backup goes only to a private repository |
| Project.6.9 | A file in which the secret scan finds a secret stays out of the backup |
| Project.6.10 | The wiki is outside this repository's folder |

## Capabilities

### New Capabilities
- `local-wiki`: a local wiki that holds the owner's notes and data beside current copies of the project's requirements and documents, with a private backup

### Modified Capabilities
None.

## Impact

- New Python package `tools/wiki/` and its tests, with no new packages
- `tools/graph/`: its lock and background start move to a shared module, and the git hooks start both updates. Its behavior stays the same.
- New `.claude/settings.json`, with one hook that starts the update when an agent session starts
- `AGENTS.md` and `README.md`
- One new private repository on the owner's GitHub account
- No existing requirement changes
