import { genieCut, stripMatrix, type Box } from "./genieMath";

const STRIPS = 44;

interface Block {
  el: Element;
  box: Box;
}

const place = (el: HTMLElement | SVGElement, { x, y, w, h }: Box) => {
  el.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;max-height:none;margin:0;visibility:visible;transform:none`;
};

/**
 * Plays the genie by slicing a live copy of the panel into thin strips and bending each one
 * toward the dock icon. Plain transforms, so it runs in every browser.
 * `panel` wraps one sheet of glass holding a title bar and a `.lg-window-body`.
 */
export function playGenie(
  panel: HTMLElement,
  icon: HTMLElement,
  direction: "open" | "close",
): Promise<void> {
  const p = panel.getBoundingClientRect();
  const i = icon.getBoundingClientRect();
  const win: Box = { x: p.left, y: p.top, w: p.width, h: p.height };
  const goal: Box = { x: i.left + i.width * 0.14, y: i.top + 4, w: i.width * 0.72, h: i.height - 10 };
  // Whole pixels, so the browser never softens a strip's edge before bending it.
  const stripH = Math.max(4, Math.round(win.h / STRIPS));

  const relative = (el: Element, from: DOMRect): Box => {
    const r = el.getBoundingClientRect();
    return { x: r.left - from.left, y: r.top - from.top, w: r.width, h: r.height };
  };
  const glass = panel.firstElementChild as HTMLElement;
  const bar = glass.querySelector(".lg-window-bar") as HTMLElement;
  const body = glass.querySelector(".lg-window-body") as HTMLElement;
  const barBox = relative(bar, p);
  const bodyBox = relative(body, p);
  const bodyRect = body.getBoundingClientRect();
  const blocks: Block[] = [...body.children].map((el) => ({ el, box: relative(el, bodyRect) }));

  const layer = document.createElement("div");
  layer.className = "lg-genie";
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;

  const strips: { el: HTMLElement; top: number; h: number }[] = [];
  for (let top = 0; top < win.h; top += stripH) {
    // One extra pixel tucks under the next strip and hides the join.
    const h = Math.min(stripH + 1, win.h - top);
    // Each strip only copies the blocks that cross it. Copying the whole window every time
    // makes slower phones stutter.
    const crosses = (y: number, height: number) => y < top + stripH + 2 && y + height > top - 2;

    const strip = document.createElement("div");
    strip.style.cssText = `width:${win.w}px;height:${h}px`;
    const sheet = glass.cloneNode(false) as HTMLElement;
    place(sheet, { x: 0, y: -top, w: win.w, h: win.h });
    sheet.style.setProperty("--lg-radius", glass.style.getPropertyValue("--lg-radius"));
    if (crosses(barBox.y, barBox.h)) {
      const copy = bar.cloneNode(true) as HTMLElement;
      place(copy, barBox);
      sheet.appendChild(copy);
    }
    const inner = body.cloneNode(false) as HTMLElement;
    place(inner, bodyBox);
    inner.style.overflow = "hidden";
    for (const { el, box } of blocks) {
      if (!crosses(bodyBox.y + box.y, box.h)) continue;
      const copy = el.cloneNode(true) as HTMLElement | SVGElement;
      place(copy, box);
      inner.appendChild(copy);
    }
    sheet.appendChild(inner);
    strip.appendChild(sheet);
    layer.appendChild(strip);
    strips.push({ el: strip, top, h });
  }
  (panel.parentElement ?? document.body).appendChild(layer);

  const draw = (t: number) => {
    for (const { el, top, h } of strips) {
      const matrix = stripMatrix(
        genieCut(t, win, goal, top / win.h),
        genieCut(t, win, goal, (top + h) / win.h),
        win.w,
        h,
      );
      el.style.transform = `matrix3d(${matrix.map((n) => n.toFixed(6)).join()})`;
    }
    layer.style.opacity = String(Math.min(1, (1 - t) / 0.08));
  };

  const duration = direction === "open" ? 640 : 560;
  draw(direction === "open" ? 1 : 0);

  return new Promise((resolve) => {
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      const k = Math.min(1, (now - start) / duration);
      const eased = direction === "open" ? 1 - (1 - k) ** 2.2 : k ** 1.35;
      draw(direction === "open" ? 1 - eased : eased);
      if (k < 1) requestAnimationFrame(tick);
      else {
        // Leave the last frame up for one paint so the real window can take its place.
        requestAnimationFrame(() => layer.remove());
        resolve();
      }
    };
    requestAnimationFrame(tick);
  });
}
