// The line mark at full size: its two lines and two arcs cut the stage into four quarters,
// one per founder and one left open. The crossing slides toward whoever you point at.
import gsap from "gsap";

type Point = { x: number; y: number };

// where the lines cross, as fractions of the stage
const HOME: Point = { x: 0.5, y: 0.5 };
const TOWARD: Record<string, Point> = {
  tl: { x: 0.57, y: 0.55 },
  tr: { x: 0.43, y: 0.55 },
  bl: { x: 0.57, y: 0.45 },
  br: { x: 0.43, y: 0.45 },
};

export function createFounders(root: HTMLElement, reduced: boolean, onChange: () => void) {
  const stage = root.querySelector<HTMLElement>(".founders__stage")!;
  const quarters = [...stage.querySelectorAll<HTMLElement>(".q")];
  const path = (name: string) => stage.querySelector<SVGPathElement>(`[data-line="${name}"]`)!;
  const lines = ["up", "down", "left", "right", "tl", "br"].map(path);
  const wide = matchMedia("(min-width: 861px)");
  const at = { ...HOME };

  const draw = () => {
    const w = stage.clientWidth;
    const h = stage.querySelector<HTMLElement>(".founders__quarters")!.clientHeight;
    const x = Math.round(at.x * w);
    const y = Math.round(at.y * h);
    stage.style.setProperty("--cx", `${x}px`);
    stage.style.setProperty("--cy", `${y}px`);
    const d = [
      `M${x} ${y}V0`,
      `M${x} ${y}V${h}`,
      `M${x} ${y}H0`,
      `M${x} ${y}H${w}`,
      `M${x} 0A${x} ${y} 0 0 1 0 ${y}`,
      `M${x} ${h}A${w - x} ${h - y} 0 0 1 ${w} ${y}`,
    ];
    lines.forEach((line, i) => line.setAttribute("d", d[i]));
  };

  let active = "";
  const activate = (key: string) => {
    if (key === active) return;
    active = key;
    for (const q of quarters) q.classList.toggle("is-on", q.dataset.q === key);
    root.classList.toggle("has-on", key !== "");
    stage.dataset.on = key;
    onChange();
    if (!wide.matches) return;
    const target = TOWARD[key] ?? HOME;
    if (reduced) {
      Object.assign(at, target);
      draw();
    } else gsap.to(at, { ...target, duration: 0.9, ease: "power4.out", overwrite: true, onUpdate: draw });
  };

  for (const q of quarters) {
    const key = q.dataset.q!;
    q.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && activate(key));
    q.addEventListener("click", () => activate(key));
    q.addEventListener("focusin", () => activate(key));
  }
  stage.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse" && !stage.contains(document.activeElement)) activate("");
  });
  stage.addEventListener("focusout", (e) => {
    if (!stage.contains(e.relatedTarget as Node | null)) activate("");
  });

  new ResizeObserver(draw).observe(stage);
  draw();
}
