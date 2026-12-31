import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { agents, appHome, checking, focused, keys, layout, nextCommand, openOverlay, props, readTextFile, run, settings as appSettings, setShared, shared, spaces, theme, updates, window, writeTextFile } from "herdr";

// Key command -> the shared token that hands it to the copy showing that list.
const NAV_KEYS = { "agents-nav": "silver-side.agents-nav", "spaces-nav": "silver-side.spaces-nav" };
import { AgentList, groupedBySpace } from "./agents.js";
import { SidebarMenu, formatShortcut, icon } from "./menus.js";
import { SpaceList } from "./spaces.js";
import { surface } from "./squircle.js";
import { SIDEBAR, DEFAULT_SIDEBAR_WIDTH, expanded, findNode, sidebarMode, rememberWidth, toggleSidebar } from "./sidebar.js";

export default class SheetSide extends View {
  init(_props, cx) {
    const options = props();
    if (options?.menu) { this.menu = new SidebarMenu(options, cx); return; }
    this.part = options?.part ?? "spaces";
    const persist = !checking();
    if (this.part === "spaces") {
      this.spaces = new SpaceList(cx, persist);
      this.scroll = ScrollHandle.new();
      this.navKey = NAV_KEYS["spaces-nav"];
    } else if (this.part === "agents") {
      this.agents = new AgentList(cx, persist);
      this.navKey = NAV_KEYS["agents-nav"];
    }
    if (this.navKey) {
      this.navHandle = cx.focus_handle();
      this.navToken = shared(this.navKey);
    }
    if (!persist) return;
    // A key command may reach any shown copy; the shared token hands it to the copy with that list.
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        const key = NAV_KEYS[c];
        if (!key) continue;
        if (key === this.navKey) this.startNav();
        else setShared(key, Date.now());
        cx.notify();
      }
    });
  }

  // The list the keyboard cursor walks: agents by address, spaces by id.
  navList() {
    return this.agents ?? this.spaces;
  }

  navOrder() {
    return this.agents ? this.agents.order.map(a => a.address) : this.spaces.order;
  }

  startNav() {
    const order = this.navOrder();
    if (!order.length) return;
    this.returnPane = focused()?.pane ?? null;
    const here = this.agents ? this.agents.order.find(a => a.focused)?.address : spaces().find(s => s.active)?.id;
    this.setCursor(order.includes(here) ? here : order[0]);
    this.navSeen = false;
    this.navHandle.focus();
  }

  endNav(pane) {
    this.setCursor(null);
    if (pane) run("pane.focus", { pane });
  }

  cursorAgent() {
    return this.agents.order.find(a => a.address === this.agents.cursor) ?? null;
  }

  setCursor(id) {
    this.navList().cursor = id;
    if (this.agents) this.agents.point(this.cursorAgent()?.space ?? null);
    else this.revealCursor = id !== null;
  }

  moveCursor(by) {
    const order = this.navOrder();
    if (!order.length) return;
    const at = order.indexOf(this.navList().cursor);
    this.setCursor(order[(Math.max(at, 0) + by + order.length) % order.length]);
  }

  onNavKey(e, cx) {
    const id = this.navList().cursor;
    if (id === null) return;
    const space = this.agents ? this.cursorAgent()?.space : id;
    if (!space) return;
    const k = e.key;
    if (k === "r" && e.modifiers.control) {
      this.endNav(null);
      openOverlay({ mod: "silver-worktree", kind: "dialog", width: 440, height: 260, props: { space, action: "remove" } });
    } else if (k === "n" && e.modifiers.control) {
      this.endNav(null);
      openOverlay({ mod: "worktree", kind: "dialog", width: 440, height: 260, props: { space, action: "new" } });
    } else if (k === "down" || k === "j") this.moveCursor(1);
    else if (k === "up" || k === "k") this.moveCursor(-1);
    else if (k === "enter" && this.agents) this.endNav(this.cursorAgent().pane);
    else if (k === "enter") {
      this.endNav(null);
      run("space.select", { id: space });
      // The selected space's focused pane is known only after the switch lands.
      cx.timer.after(50, () => { const pane = focused()?.pane; if (pane) run("pane.focus", { pane }); });
    } else if (k === "escape") this.endNav(this.returnPane);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  // Picks up a nav handed over by another copy, and drops the cursor when a click takes the keyboard.
  watchNav(cx) {
    const token = shared(this.navKey);
    if (token !== this.navToken) {
      this.navToken = token;
      // Focus cannot change inside a render.
      cx.timer.after(0, (cx) => { this.startNav(); cx.notify(); });
    }
    const list = this.navList();
    if (list.cursor === null) return;
    if (this.navHandle.is_focused()) this.navSeen = true;
    else if (this.navSeen) {
      list.cursor = null;
      cx.timer.after(0, (cx) => { this.agents?.point(null); cx.notify(); });
      return;
    }
    // Losing focus doesn't redraw this view, so look again soon.
    if (!this.navPoll) {
      this.navPoll = true;
      cx.timer.after(120, (cx) => { this.navPoll = false; cx.notify(); });
    }
  }

  button(t, id, glyph, label, action) {
    return surface(this, id, { r: 9, hover: t.hover }, h_flex()).size(26).flex_none().items_center().justify_center()
      .text_color(t.dim).hover(s => s.text_color(t.foreground)).cursor_pointer().tooltip(label)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(icon(glyph, 15));
  }

  search(t, mac, width) {
    const hint = formatShortcut(keys().find(k => k.section === "global" && k.action === "app.palette")?.keys, mac);
    // A recessed paper well, the one text field in the chrome.
    return surface(this, "sheet-search", { r: 10, fill: t.raised, line: t.border }, h_flex())
      .h(30).flex_1().min_w(0).items_center().px(9).gap(8)
      .text_color(t.dim).hover(s => s.text_color(t.foreground)).cursor_pointer()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run("app.palette"))
      .child(image("frame/welcome/herdr.png").size(16).rounded(4).flex_none())
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child("Search or run"))
      .when(Boolean(hint) && width >= 210, el => el.child(div().flex_none().text_size(11).child(hint)));
  }

  top(t, narrow, mac, width) {
    const label = narrow ? "Expand sidebar" : sidebarMode() === "hide" ? "Hide sidebar" : "Fold sidebar";
    const toggle = this.button(t, "sheet-sidebar-toggle", "sidebar", label,
      toggleSidebar);
    const hasLights = mac && !window()?.fullscreen;
    if (narrow) {
      // The bottom expand button stays clear of the native title bar at any zoom.
      const rail = h_flex().size_full().justify_center();
      return hasLights && window()?.titlebar === "none" ? rail : rail.pt(11).items_center().child(toggle);
    }

    // The window buttons take this row's left side, so the search field sits under them.
    // pt(11): the row's middle meets the tab labels' (46 - 35/2), one line across the top.
    if (hasLights) return h_flex().size_full().pt(11).pr(8).items_center().justify_end().child(toggle);
    return h_flex().size_full().pt(11).pl(10).pr(8).gap(3).items_center().child(this.search(t, mac, width)).child(toggle);
  }

  // "Agents 12": the window has no status row to count them. Grouped by space, no
  // "Needs you" group says how many need you, so the heading does.
  agentsTitle(t) {
    const list = agents();
    const needs = groupedBySpace() ? list.filter(a => a.status === "blocked").length : 0;
    return h_flex().gap(6).items_center().child("Agents")
      .when(list.length > 0, el => el.child(div().text_color(t.dim).opacity(0.8).child(String(list.length))))
      .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`${needs} ${needs === 1 ? "needs" : "need"} you`)));
  }

  heading(t, title) {
    return h_flex().h(30).flex_none().px(8).items_center().justify_between()
      .text_size(11.5).font_medium().text_color(t.dim).child(title);
  }

  footer(t, narrow) {
    const machine = spaces().find(s => s.active)?.machine ?? null;
    const label = machine ?? "This computer";
    const openMachines = () => openOverlay({ mod: "silver-side", kind: "popup", width: 220, height: 320,
      props: { menu: "machines" } });
    const { app, mode } = updates();
    const settings = this.button(t, "sheet-settings", "settings", "Settings", () => run("app.settings"))
      .relative().when(Boolean(app.ready || (app.available && !(mode === "auto" && app.downloading))), el => el.child(div().absolute().top(3).right(3).size(5).rounded_full().bg(t.accent)));
    if (narrow) return h_flex().size_full().items_center().justify_center()
      .child(this.button(t, "sheet-machines", machine ? "server" : "monitor", label, openMachines).w(22))
      .child(settings.w(22));
    const right = h_flex().gap(2).flex_none().items_center().child(this.modeButton(t)).child(settings);

    // A hairline like the one over Agents: a long list ends here instead of running into the footer.
    return h_flex().size_full().px(8).items_center().justify_between().border_t(1).border_color(t.border)
      .child(surface(this, "sheet-machines", { r: 10, hover: t.hover }, h_flex()).h(28).min_w(0).px(8).gap(9).items_center()
        .text_size(12.5).text_color(t.muted).hover(s => s.text_color(t.foreground)).cursor_pointer().on_click(openMachines)
        .child(icon(machine ? "server" : "monitor", 15))
        .child(div().min_w(0).truncate().child(label)).child(icon("chevron-down", 13)))
      .child(right);
  }

  // Flips light and dark by saving settings.json's appearance, which Herdr applies live.
  modeButton(t) {
    const dark = Boolean(appSettings().dark);
    return surface(this, "sheet-mode", { r: 9, hover: t.hover }, h_flex()).size(26).flex_none().items_center().justify_center()
      .text_color(t.dim).hover(s => s.text_color(t.foreground)).cursor_pointer().tooltip(dark ? "Light mode" : "Dark mode")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => cx.spawn(async () => {
        const path = `${appHome()}/settings.json`;
        const old = await readTextFile(path);
        const next = { ...(old ? JSON.parse(old) : {}), appearance: dark ? "light" : "dark" };
        await writeTextFile(path, `${JSON.stringify(next, null, 2)}\n`, old);
      }))
      .child(svg(`mods/silver-side/${dark ? "sun" : "moon"}.svg`).size(15).flex_none());
  }

  revealSpace() {
    if (this.spaces.activeAt >= 0) this.scroll.scroll_to_item(this.spaces.activeAt);
  }

  cancelSpaceDrag(cx) {
    if (this.spaces.pressed === null) return;
    this.spaces.pressed = this.spaces.over = null;
    cx.notify();
  }

  spaceList(t, narrow, mac, width, cx) {
    this.watchNav(cx);
    const searchRow = mac && !narrow && !window()?.fullscreen;
    const allSpaces = spaces();
    const spaceRows = this.spaces.rows(t, narrow, allSpaces);
    if (this.revealCursor && this.spaces.cursorAt >= 0) {
      this.revealCursor = false;
      this.scroll.scroll_to_item(this.spaces.cursorAt);
    }
    const active = allSpaces.find(s => s.active)?.id;
    if (active !== this.revealed || this.spaces.activeAt !== this.revealedAt || this.narrow !== narrow) {
      this.revealed = active;
      this.revealedAt = this.spaces.activeAt;
      this.narrow = narrow;
      this.revealSpace();
    }
    return v_flex().size_full().min_h(0).text_size(13)
      .track_focus(this.navHandle)
      .on_key_down((e, cx) => this.onNavKey(e, cx))
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button !== "left") this.cancelSpaceDrag(cx);
      })
      .when(searchRow, el => el.child(h_flex().flex_none().px(8).child(this.search(t, mac, width))))
      .child(this.heading(t, narrow ? "" : "Spaces").mt(1).mx(narrow ? 0 : 8)
        .when(narrow, el => el.justify_center().px(0))
        .child(this.button(t, "sheet-new-space", "plus", "New space", () => run("space.new"))))
      .child(v_flex().id("sheet-spaces").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").track_scroll(this.scroll)
        .on_size_change((_size, cx) => {
          if (this.spaces.activeAt < 0) return;
          this.revealSpace();
          cx.notify();
        })
        .on_mouse_up("left", (_e, cx) => this.cancelSpaceDrag(cx))
        .children(spaceRows));
  }

  agentList(t, narrow, cx) {
    this.watchNav(cx);
    const grouped = groupedBySpace();
    const sort = this.button(t, "sheet-agent-sort", grouped ? "layers" : "clock",
      `Sort agents: ${grouped ? "Grouped by space" : "Priority"}`,
      () => openOverlay({ mod: "agents", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }));
    return v_flex().size_full().min_h(0).text_size(13)
      .track_focus(this.navHandle)
      .on_key_down((e, cx) => this.onNavKey(e, cx))
      .when(!narrow, el => el.child(this.heading(t, this.agentsTitle(t)).mx(8).mt(6).child(sort)))
      .when(!narrow && agents().length === 0, el => el.child(div().px(16).text_size(12).line_height("18px").text_color(t.dim)
        .tooltip("Older versions and agents inside tmux may not report it.")
        .child("Agents show up here once they report their status.")))
      .child(v_flex().id("sheet-agents").flex_1().min_h(0).px(narrow ? 0 : 8)
        .overflow_y_scrollbar().mode("hover").children(this.agents.rows(t, narrow)))
      .when(narrow, el => el.child(h_flex().h(28).flex_none().items_center().justify_center()
        .child(div().id("sheet-agents-expand").text_color(t.dim).hover(s => s.text_color(t.foreground)).tooltip("Expand sidebar")
          .on_click(toggleSidebar).child("»"))));
  }

  render(cx) {
    const t = theme();
    if (this.menu) return this.menu.render(t);
    const root = layout();
    const node = findNode(root, SIDEBAR.id);
    const width = node?.size?.px ?? DEFAULT_SIDEBAR_WIDTH;
    const narrow = !expanded(width);
    if (this.part === "top") rememberWidth(root, node);
    switch (this.part) {
      case "top": return this.top(t, narrow, window()?.platform === "macos", width);
      case "foot": return this.footer(t, narrow);
      case "agents": return this.agents ? this.agentList(t, narrow, cx) : div().size_full();
      default: return this.spaces ? this.spaceList(t, narrow, window()?.platform === "macos", width, cx) : div().size_full();
    }
  }
}
