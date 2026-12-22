// Removes a worktree space once its branch's one PR is merged, through the silver-worktree remover.
import { agents, exec, openOverlay, panes, spaces } from "herdr";
import { backgroundOnly, settle } from "./background.js";
import { place } from "./spaces.js";

const EVERY = 180_000;
const handled = new Set(); // worktree folders already handed to the remover this run
const mainOf = new Map(); // folder -> its repo's main checkout, null outside git

async function git(cwd, args) {
  try {
    const r = await exec("git", args, { cwd });
    return r.code === 0 ? r.stdout.trim() : null;
  } catch { return null; }
}

async function repoMain(folder) {
  if (!mainOf.has(folder)) {
    const common = await git(folder, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
    mainOf.set(folder, common?.endsWith("/.git") ? common.slice(0, -5) : null);
  }
  return mainOf.get(folder);
}

// Linked checkouts of a repo that are on a branch: { top, branch }.
async function linked(main) {
  const out = await git(main, ["worktree", "list", "--porcelain"]);
  if (!out) return [];
  return out.split(/\n\n+/).slice(1).map(block => block.split("\n"))
    .filter(lines => !lines.some(l => l === "bare" || l.startsWith("locked") || l.startsWith("prunable")))
    .map(lines => ({
      top: lines.find(l => l.startsWith("worktree "))?.slice(9),
      branch: lines.find(l => l.startsWith("branch refs/heads/"))?.slice(18),
    }))
    .filter(w => w.top && w.branch);
}

async function pullRequests(main) {
  try {
    const r = await exec("gh", ["pr", "list", "--state", "all", "--limit", "300", "--json", "number,state,headRefName,baseRefName"], { cwd: main, timeout: 60_000 });
    return r.code === 0 ? JSON.parse(r.stdout) : null;
  } catch { return null; }
}

// One merged PR from the branch, and no other PR from it or stacked on it.
function mergedAlone(prs, branch) {
  const own = prs.filter(p => p.headRefName === branch);
  const stacked = prs.some(p => p.baseRefName === branch && p.state === "OPEN");
  return own.length === 1 && own[0].state === "MERGED" && !stacked;
}

function busy(spaceId) {
  const quiet = backgroundOnly();
  return agents().some(a => a.space === spaceId && ["working", "blocked"].includes(settle(a.status, a.address, quiet)));
}

async function sweep() {
  const ps = panes();
  const local = spaces().filter(s => !s.machine).map(s => ({ s, at: place(s, ps) })).filter(x => x.at);
  const mains = new Set();
  for (const { at } of local) {
    const main = await repoMain(at);
    if (main) mains.add(main);
  }
  for (const main of mains) {
    const trees = (await linked(main)).filter(w => !handled.has(w.top));
    if (!trees.length) continue;
    const prs = await pullRequests(main);
    if (!prs) continue;
    for (const w of trees) {
      if (!mergedAlone(prs, w.branch)) continue;
      const shown = local.find(({ at }) => at === w.top || at.startsWith(`${w.top}/`))?.s;
      // Only worktrees this app shows; an agent still at work keeps it for the next sweep.
      if (!shown || busy(shown.id)) continue;
      handled.add(w.top);
      openOverlay({ mod: "silver-worktree", kind: "window", width: 440, height: 180,
        props: { space: shown.id, action: "remove", auto: true } });
      // One remove at a time: its archive script stops servers and frees ports.
      return;
    }
  }
}

export function startMergedWatch(cx) {
  let running = false;
  const tick = (cx) => {
    if (running) return;
    running = true;
    cx.spawn(async () => { try { await sweep(); } finally { running = false; } });
  };
  cx.timer.after(20_000, tick);
  cx.timer.every(EVERY, tick);
}
