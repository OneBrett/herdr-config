# herdr-config

A personal setup for the [Herdr](https://herdr.dev) desktop app: a **Silver** layout
with squircle shapes, IBM Plex Mono, light and dark themes, and a tmux-style
`ctrl+space` prefix for the keyboard.

## What is in it

| Path | What it is |
|---|---|
| `layouts/silver.json` | The Silver layout: card panes, a gold focus line, IBM Plex Mono. |
| `themes/silver.json`, `themes/silver-dark.json` | Light (silver) and dark (titanium) themes. The layout follows the system appearance. |
| `mods/silver-side/` | Sidebar: spaces, agents, search, and the light/dark mode button. It also holds the fonts. |
| `mods/silver-tabs/` | Tab bar with squircle pill tabs. |
| `mods/silver-pane/` | Pane header. |
| `mods/picker-plus/` | The `ctrl+space w` picker, with a pinned space title while it scrolls. |
| `keys.json` | All keybindings (see below). |
| `settings.json` | App settings. |

### Shapes

Each squircle corner is a quarter superellipse (`|x|^4 + |y|^4 = 1`). Where a corner
meets a straight edge, its curvature and the first derivative of the curvature are
zero, so the outline is G3-continuous. The shapes are in `squircle.js`. Each mod has
its own copy, because Herdr does not let a mod import from another mod folder.
Herdr draws the pane frames itself, so those corners are circular.

### Colors

| Role | Color |
|---|---|
| Needs you (blocked) | `#FF2800` |
| Working, main accent | `#FF6B35` |
| Selection | `#FFD166` |
| Done | `#2EC4B6` |
| Buttons | `#0B1320` |
| Lines and outlines | `#111111`, `#F6F5F2`, `#A7A7A7` |
| Focused pane | `#D4AF37` |

## Install

WARNING: Step 2 replaces your `keys.json` and `settings.json`. Make a copy of them first.

1. Install Herdr, then open it once so that it creates `~/.config/herdr-app`.
2. Copy `layouts/`, `themes/`, `mods/`, `keys.json` and `settings.json` from this repo into `~/.config/herdr-app/`.
3. Run `herdr-app do layout.switch --name silver`, or press `ctrl+shift+l` until Silver shows.

The fonts load from `mods/silver-side/fonts/`, so you do not need to install them.
To go back to the default look, run `herdr-app do layout.switch --name main`.

## Keybindings

Press `ctrl+space`, release it, then press the next key. To send `ctrl+space` to the
terminal, press it two times.

| Keys | Action |
|---|---|
| `ctrl+space w` | Go to a tab, space or agent (picker-plus) |
| `ctrl+space g` | Go to (the shipped picker) |
| `ctrl+space e` | Cursor on the sidebar Agents list, with its space outlined: `j`/`k` or `↑`/`↓` move, `Enter` goes, `ctrl+n` makes a new worktree off its space, `ctrl+r` removes the agent's worktree (asks first), `Esc` leaves |
| `ctrl+space c` | New tab |
| `ctrl+space n` / `p` | Next / previous tab |
| `ctrl+space 1`–`9` | Go to tab 1–9 |
| `ctrl+space shift+x` | Close tab |
| `ctrl+space shift+t` | Rename tab |
| `ctrl+space shift+n` | New space |
| `ctrl+space shift+w` | Rename space |
| `ctrl+space shift+d` | Close space |
| `ctrl+space v` | Split pane to the right |
| `ctrl+space -` | Split pane down |
| `ctrl+space x` | Close pane |
| `ctrl+space z` | Zoom pane |
| `ctrl+space h` `j` `k` `l` | Move to the pane on the left, below, above, right |
| `ctrl+space shift+h` `j` `k` `l` | Swap the pane in that direction |
| `ctrl+space shift+p` | Rename pane |
| `ctrl+space b` | Show or hide the sidebar |
| `ctrl+space s` | Cursor on the sidebar Spaces list, outlined in teal: same keys as `ctrl+space e` |
| `ctrl+space ,` | Settings |
| `ctrl+space ?` | Help |
| `ctrl+space ctrl+space` | Send `ctrl+space` to the terminal |

### In the picker (`ctrl+space w`)

| Keys | Action |
|---|---|
| Type | Filter tabs, spaces and agents |
| `↑` / `↓`, `Enter` | Move and go |
| `ctrl+d` | Close the selected tab |
| `ctrl+n` | New worktree off the selected row's space (the current space on other rows) |
| `ctrl+r` | Remove the selected row's worktree (asks first) |
| `Esc` | Close |

The other bindings in `keys.json` are Herdr's defaults, for example `cmd+p` (picker),
`cmd+shift+p` (command palette), `cmd+d` (split right) and `ctrl+1`–`9` (spaces).

## Agent state with background tasks

Claude Code reports `working` (OSC 7501) after its turn ends while a background
shell or a `Monitor` runs. Its status message then ends in "still running", and
the terminal has `records`.

- **Fix B (in use):** `mods/silver-*/background.js` shows such an agent as idle in
  the sidebar, the tabs, and the pane header. This is a desktop change only. The
  core, the mobile app, `hc wait`, and the "done" sound and notification still
  see `working`.
- **Fix A (not done):** Start dev servers with `hc run --bg --name dev …`, not
  with a Bash background shell. The Claude session then reports `done` on every
  client. Fix A does not cover a `Monitor` or a subagent. Before you use it, make
  sure that it does not interfere with agent channel messages (`hc send`, notes
  to parent agents).

## Fonts

IBM Plex Mono is © IBM Corp. and licensed under the SIL Open Font License 1.1.
See `mods/silver-side/fonts/OFL.txt`.
