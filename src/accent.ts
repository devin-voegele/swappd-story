// Colour trial: swap the neon green for an icy cyan and back.
// The colours live in styles.css (--lime, --lime-rgb, --lime-deep). Canvases and shaders cannot
// read CSS by themselves, so they take `accent` from here on every frame.
// To remove the trial: drop the switch (mountAccentSwitch) and its styles.

type Accent = "lime" | "ice";

export const accent = {
  gl: [212 / 255, 1, 31 / 255] as [number, number, number],
  css: "212,255,31",
  /** goes up on every change, so a still canvas knows to redraw */
  version: 0,
};

const KEY = "swappd-accent";

function apply(name: Accent) {
  const root = document.documentElement;
  root.dataset.accent = name;
  const [r, g, b] = getComputedStyle(root).getPropertyValue("--lime-rgb").trim().split(/\s+/).map(Number);
  accent.gl = [r / 255, g / 255, b / 255];
  accent.css = `${r},${g},${b}`;
  accent.version++;
}

function remembered(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage can be blocked; the switch still works for this visit
  }
}

/** The switch is a tool for us, not for visitors: it shows on a local copy, or with ?colours in the address. */
export function mountAccentSwitch() {
  const query = new URLSearchParams(location.search);
  const local = ["localhost", "127.0.0.1", ""].includes(location.hostname);
  if (!local && !query.has("colours")) return;

  let current: Accent = (query.get("accent") ?? remembered()) === "ice" ? "ice" : "lime";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "accent-switch";

  const show = () => {
    apply(current);
    button.textContent = current === "lime" ? "Try ice blue" : "Back to green";
    button.setAttribute("aria-pressed", String(current === "ice"));
  };
  button.addEventListener("click", () => {
    current = current === "lime" ? "ice" : "lime";
    try {
      localStorage.setItem(KEY, current);
    } catch {
      /* not remembered, nothing else changes */
    }
    show();
  });

  document.body.append(button);
  show();
}
