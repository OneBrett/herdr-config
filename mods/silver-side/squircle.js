// Squircle surfaces: each corner is a quarter superellipse |x|^5 + |y|^5 = 1.
// At the joint with a straight edge its curvature and the curvature's first
// derivatives are zero, so the outline is G3-continuous (no visible kink).

import { div, PathBuilder } from "gpui-kit";
import { settings } from "herdr";

const N = 5;
const STEPS = 18;
const paths = new Map();
const pow = (v) => Math.sign(v) * Math.abs(v) ** (2 / N);

/** A superellipse-cornered rectangle path. Coordinates are percents, so it follows zoom. */
export function squirclePath(w, h, r, stroke = 0) {
  const key = `${w}|${h}|${r}|${stroke}`;
  let path = paths.get(key);
  if (path) return path;
  if (paths.size > 512) paths.clear();
  const i = stroke / 2;
  const W = w - stroke;
  const H = h - stroke;
  const e = Math.max(0, Math.min(r, W / 2, H / 2));
  const X = (x) => `${(x / w) * 100}%`;
  const Y = (y) => `${(y / h) * 100}%`;
  const b = stroke ? PathBuilder.stroke(stroke) : PathBuilder.fill();
  b.move_to(X(i + e), Y(i));
  const corners = [
    [i + W - e, i + e, -90],
    [i + W - e, i + H - e, 0],
    [i + e, i + H - e, 90],
    [i + e, i + e, 180],
  ];
  for (const [cx, cy, from] of corners) {
    for (let s = 0; s <= STEPS; s++) {
      const a = ((from + (90 * s) / STEPS) * Math.PI) / 180;
      b.line_to(X(cx + e * pow(Math.cos(a))), Y(cy + e * pow(Math.sin(a))));
    }
  }
  path = b.close().build();
  paths.set(key, path);
  return path;
}

/** Paint layer for a known size: fill, then an optional hairline. Put it first among children. */
export function squircleLayer(w, h, r, fill, line, lineWidth = 1) {
  const layer = div().absolute().top(0).left(0).size_full();
  if (!w || !h) return layer;
  const paint = (path, color) => globalThis.window.paint_path(path, color).absolute().top(0).left(0).size_full();
  if (fill) layer.child(paint(squirclePath(w, h, r), fill));
  if (line) layer.child(paint(squirclePath(w, h, r, lineWidth), line));
  return layer;
}

/** A fixed-size squircle tile, such as an avatar or an icon button. */
export function squircleBox(size, r, fill, line) {
  return div().relative().flex_none().size(size).child(squircleLayer(size, size, r, fill, line));
}

/**
 * Makes `el` a flexible squircle surface: it measures itself, then paints. `view` keeps
 * sizes and the hovered id. Before the first layout it falls back to a plain rounded fill.
 */
export function surface(view, id, { r = 10, fill = null, line = null, lineWidth = 1, hover = null } = {}, el = div()) {
  view.__sq ??= new Map();
  const size = view.__sq.get(id);
  const hovered = hover && view.__hover === id;
  const paint = hovered ? hover : fill;
  el.id(id)
    .relative()
    .on_size_change((s, cx) => {
      const z = Number(settings()?.zoom) || 1;
      const next = { w: Math.round(s.width / z), h: Math.round(s.height / z) };
      const old = view.__sq.get(id);
      if (old && old.w === next.w && old.h === next.h) return;
      view.__sq.set(id, next);
      cx.notify();
    });
  if (hover) {
    el.on_hover((on, cx) => {
      if (on) view.__hover = id;
      else if (view.__hover === id) view.__hover = null;
      cx.notify();
    });
  }
  if (size) return el.child(squircleLayer(size.w, size.h, r, paint, line, lineWidth));
  if (paint) el.bg(paint);
  if (line) el.border_1().border_color(line);
  return el.rounded(r * 0.7);
}

/** A centered squircle tile around `content`, such as a letter mark. */
export function squircleTile(size, r, fill, content, line = null) {
  return div().relative().flex().flex_none().size(size).items_center().justify_center()
    .child(squircleLayer(size, size, r, fill, line))
    .child(content);
}
