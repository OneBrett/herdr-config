import { agents, terminals } from "herdr";

// Claude Code keeps reporting "working" after its turn ends while a background shell or
// monitor runs; show that agent as idle. Desktop only: the core and mobile still say working.
const BACKGROUND_ONLY = /\bstill running$/;
const rank = { blocked: 4, done: 3, working: 2, idle: 1 };

export function backgroundOnly(all = terminals()) {
  return new Set(all.filter(k => k.status === "working"
    && BACKGROUND_ONLY.test(k.report?.msg ?? "")
    && Object.keys(k.records ?? {}).length > 0).map(k => k.address));
}

export const settle = (status, address, quiet) => status === "working" && quiet.has(address) ? "idle" : status;

/** The most urgent settled status of the agents that `match` picks; `status` is the app's. */
export function settleGroup(status, match, quiet = backgroundOnly()) {
  if (status !== "working") return status;
  return agents().filter(match)
    .map(a => settle(a.status, a.address, quiet))
    .reduce((top, next) => (rank[next] ?? 0) > (rank[top] ?? 0) ? next : top, "idle");
}
