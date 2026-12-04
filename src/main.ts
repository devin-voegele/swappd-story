import "@fontsource-variable/anybody/standard.css";
import "@fontsource-variable/instrument-sans";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource-variable/jetbrains-mono";
import "lenis/dist/lenis.css";
import "./styles.css";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { mountAccentSwitch } from "./accent";
import { createChrome } from "./chrome";
import { createEmblem } from "./emblem";
import { createFounders } from "./founders";
import { createHero } from "./hero";
import { createParticles } from "./particles";
import { createTopo } from "./topo";

gsap.registerPlugin(ScrollTrigger);
// otherwise ScrollTrigger puts a reload back where it was, behind the preloader
ScrollTrigger.clearScrollMemory("manual");

const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = matchMedia("(pointer: fine)").matches;

history.scrollRestoration = "manual";
if (!location.hash) scrollTo(0, 0);

const lenis = reduced ? null : new Lenis({ duration: 1.15 });
lenis?.on("scroll", ScrollTrigger.update);

mountAccentSwitch();

/* ───────── text helpers ───────── */
// every .roll label gets a twin that slides in on hover
for (const el of $$(".roll")) {
  const label = el.textContent ?? "";
  const first = document.createElement("span");
  const second = document.createElement("span");
  first.textContent = second.textContent = label;
  second.setAttribute("aria-hidden", "true");
  el.replaceChildren(first, second);
}

/** Wrap each word (and inline chip) so the manifesto can light up one by one. */
function splitWords(root: HTMLElement): HTMLElement[] {
  const units: HTMLElement[] = [];
  const walk = (node: Node) => {
    for (const child of [...node.childNodes]) {
      if (child instanceof HTMLElement) {
        if (child.matches(".chip")) units.push(child);
        else walk(child);
      } else if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const part of (child.textContent ?? "").split(/(\s+)/)) {
          if (!part.trim()) {
            frag.append(part);
            continue;
          }
          const span = document.createElement("span");
          span.textContent = part;
          units.push(span);
          frag.append(span);
        }
        child.replaceWith(frag);
      }
    }
  };
  walk(root);
  return units;
}

/* ───────── preloader: the clock runs to 05:00 ───────── */
/** `reveal` resolves as the curtain starts to lift, `gone` once it has left. */
function preloader(ready: Promise<void>): { reveal: Promise<void>; gone: Promise<void> } {
  const pre = $(".pre");
  if (reduced || location.hash) {
    pre.remove();
    return { reveal: Promise.resolve(), gone: Promise.resolve() };
  }
  lenis?.stop();
  pre.style.animation = "none";
  const clock = $("[data-clock]");
  const state = { s: 52 };
  let finish = () => {};
  const gone = new Promise<void>((resolve) => (finish = resolve));
  const reveal = new Promise<void>((resolve) => {
    const tl = gsap.timeline({
      onComplete: () => {
        pre.remove();
        lenis?.start();
        finish();
      },
    });
    tl.to(state, {
      s: 60,
      duration: 1.9,
      ease: "power1.inOut",
      onUpdate: () => {
        const s = Math.floor(state.s);
        clock.textContent = s >= 60 ? "05:00:00" : `04:59:${s}`;
      },
    })
      .to(".pre__bar span", { scaleX: 1, duration: 1.9, ease: "power1.inOut" }, 0)
      .to(".pre__mark path", { strokeDashoffset: 0, duration: 1.2, stagger: 0.22, ease: "power2.inOut" }, 0)
      .add(() => clock.classList.add("is-go"))
      .addPause("+=0.35", () => void ready.then(() => tl.play()))
      .to(".pre__body", { autoAlpha: 0, y: -30, duration: 0.35, ease: "power2.in" })
      .add(resolve)
      .to(".pre__slats i", { yPercent: -101, duration: 0.8, stagger: 0.07, ease: "power4.inOut" });
    pre.addEventListener("pointerdown", () => tl.timeScale(4), { once: true });
  });
  return { reveal, gone };
}

/* ───────── the app ───────── */
// it lives on its own subdomain; on a developer's machine, use the local one (pnpm start --port 4400)
if (["localhost", "127.0.0.1"].includes(location.hostname)) {
  for (const link of $$<HTMLAnchorElement>("a[data-app]")) link.href = "http://localhost:4400/login";
}

/* ───────── nav tone + menu ───────── */
const nav = $(".nav");
const menu = $(".menu");
const burger = $<HTMLButtonElement>(".burger");
let menuOpen = false;

function updateNavTone() {
  nav.classList.remove("is-solid");
  if (menuOpen) {
    nav.dataset.tone = "lime";
    return;
  }
  for (const section of $$("main > section[data-tone], footer[data-tone]")) {
    const r = section.getBoundingClientRect();
    if (r.top <= 40 && r.bottom > 40) {
      nav.dataset.tone = section.dataset.tone;
      // founders' quarters turn black under the nav, so it brings its own ground there
      nav.classList.toggle("is-solid", section.classList.contains("founders") && r.top < 0);
      return;
    }
  }
}

function setMenu(open: boolean) {
  menuOpen = open;
  nav.classList.remove("is-hidden");
  menu.classList.toggle("is-open", open);
  menu.inert = !open;
  $("#main").inert = open;
  $(".foot").inert = open;
  burger.setAttribute("aria-expanded", String(open));
  burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  if (open) lenis?.stop();
  else lenis?.start();
  updateNavTone();
}
burger.addEventListener("click", () => setMenu(!menuOpen));
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && menuOpen) {
    setMenu(false);
    burger.focus();
  }
});

for (const link of $$<HTMLAnchorElement>('a[href^="#"]')) {
  link.addEventListener("click", (e) => {
    const id = link.getAttribute("href")!;
    const target = document.querySelector<HTMLElement>(id);
    if (!target) return;
    e.preventDefault();
    if (menuOpen) setMenu(false);
    if (lenis) lenis.scrollTo(id === "#top" ? 0 : target, { duration: 1.8 });
    else target.scrollIntoView();
    if (link.classList.contains("skip")) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
  });
}
$(".rewind").addEventListener("click", () => {
  if (lenis) lenis.scrollTo(0, { duration: 3.2, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else scrollTo(0, 0);
});

/* ───────── match score ───────── */
const ranges = $$<HTMLInputElement>('.score input[type="range"]');
const scoreEl = $("[data-score]");
const shown = { v: 78 };
function updateScore(duration = 0.5) {
  let total = 0;
  for (const input of ranges) {
    const value = Number(input.value);
    total += (Number(input.dataset.weight) * value) / 5;
    input.style.setProperty("--fill", `${value * 20}%`);
    input.setAttribute("aria-valuetext", `${value} of 5`);
  }
  const score = Math.round(total);
  $<SVGElement>(".score__fill").style.strokeDashoffset = String(100 - score);
  $(".score").classList.toggle("is-low", score < 75);
  $("[data-verdict]").textContent = score >= 75 ? "Shortlist" : "Not yet";
  gsap.to(shown, {
    v: score,
    duration: reduced ? 0 : duration,
    overwrite: true,
    onUpdate: () => (scoreEl.textContent = String(Math.round(shown.v))),
  });
}
for (const input of ranges) input.addEventListener("input", () => updateScore());
updateScore(0);

/* ───────── cursor + magnetic buttons ───────── */
function cursor() {
  if (!fine || reduced) return () => {};
  document.body.classList.add("has-cursor");
  const root = $(".cursor");
  const dot = $(".cursor__dot");
  const ring = $(".cursor__ring");
  const label = $(".cursor__ring span");
  const pos = { x: -100, y: -100, rx: -100, ry: -100 };
  addEventListener(
    "pointermove",
    (e) => {
      pos.x = e.clientX;
      pos.y = e.clientY;
      const target = e.target as Element;
      const interactive = target.closest("a, button, input");
      const labelled = interactive ? null : target.closest<HTMLElement>("[data-cursor]");
      root.classList.remove("is-out");
      root.classList.toggle("is-hover", !!interactive);
      root.classList.toggle("is-label", !!labelled);
      label.textContent = labelled?.dataset.cursor ?? "";
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => root.classList.add("is-out"));

  for (const el of $$("[data-magnetic]")) {
    const x = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    const y = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - r.left - r.width / 2) * 0.22);
      y((e.clientY - r.top - r.height / 2) * 0.32);
    });
    el.addEventListener("pointerleave", () => {
      x(0);
      y(0);
    });
  }

  for (const card of $$(".spot__grid a")) {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      gsap.to(card, {
        rotateY: ((e.clientX - r.left) / r.width - 0.5) * 16,
        rotateX: (0.5 - (e.clientY - r.top) / r.height) * 12,
        duration: 0.4,
      });
    });
    card.addEventListener("pointerleave", () => gsap.to(card, { rotateX: 0, rotateY: 0, duration: 0.7, ease: "power3.out" }));
  }

  return () => {
    pos.rx += (pos.x - pos.rx) * 0.18;
    pos.ry += (pos.y - pos.ry) * 0.18;
    dot.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    ring.style.transform = `translate(${pos.rx}px, ${pos.ry}px)`;
  };
}

/* ───────── the winding route ───────── */
function route() {
  const wrap = $(".route");
  const ghost = $<SVGPathElement>(".route__ghost");
  const line = $<SVGPathElement>(".route__line");
  const dot = $(".route__dot");
  const stops = $$(".stop");
  let table: { y: number; len: number }[] = [];
  let total = 0;

  const build = () => {
    const narrow = innerWidth <= 860;
    const x = narrow ? 14 : wrap.clientWidth / 2;
    const bend = narrow ? 16 : Math.min(120, wrap.clientWidth * 0.1);
    const ys = stops.map((s) => s.offsetTop + (narrow ? 38 : s.offsetHeight / 2));
    const points = [0, ...ys, wrap.clientHeight];
    let d = `M ${x} 0`;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const side = i % 2 ? 1 : -1;
      d += ` C ${x + bend * side} ${a + (b - a) * 0.33}, ${x + bend * side} ${a + (b - a) * 0.67}, ${x} ${b}`;
    }
    ghost.setAttribute("d", d);
    line.setAttribute("d", d);
    total = line.getTotalLength();
    line.style.strokeDasharray = String(total);
    table = Array.from({ length: 241 }, (_, i) => {
      const len = (total * i) / 240;
      return { y: line.getPointAtLength(len).y, len };
    });
    // the CSS dots sit next to each stop; line them up with the path
    stops.forEach((s, i) => s.style.setProperty("--dot-y", `${ys[i] - s.offsetTop}px`));
    update();
  };

  const update = () => {
    if (!total) return;
    const rect = wrap.getBoundingClientRect();
    const y = Math.max(0, Math.min(rect.height, innerHeight * 0.62 - rect.top));
    const hit = table.find((p) => p.y >= y) ?? table[table.length - 1];
    const len = reduced ? total : hit.len;
    line.style.strokeDashoffset = String(total - len);
    const point = line.getPointAtLength(len);
    dot.style.transform = `translate(${point.x}px, ${point.y}px)`;
    for (const stop of stops) stop.classList.toggle("is-reached", reduced || point.y >= stop.offsetTop);
  };

  return { build, update };
}

/* ───────── scroll choreography (created top to bottom) ───────── */
function scrollScenes(hero: ReturnType<typeof createHero>, particles: Awaited<ReturnType<typeof createParticles>>) {
  // hero drifts away
  ScrollTrigger.create({
    trigger: ".hero",
    start: "top top",
    end: "bottom top",
    onUpdate: (self) => hero?.setScroll(self.progress),
  });
  if (!reduced) {
    gsap.to(".hero__content", { yPercent: 24, autoAlpha: 0.2, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });

    const words = splitWords($("[data-words]"));
    gsap.fromTo(words, { opacity: 0.13 }, { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: ".manifesto__text", start: "top 82%", end: "bottom 56%", scrub: 0.6 } });
    for (const chip of $$(".chip")) {
      gsap.fromTo(chip, { clipPath: "inset(0% 50% 0% 50% round 99px)" }, { clipPath: "inset(0% 0% 0% 0% round 99px)", duration: 0.9, ease: "power4.out", scrollTrigger: { trigger: chip, start: "top 80%", toggleActions: "play none none reverse" } });
    }
  }

  for (const path of $$<SVGPathElement>(".draw")) {
    if (reduced) break;
    const length = path.getTotalLength();
    gsap.fromTo(
      path,
      { strokeDasharray: length, strokeDashoffset: length },
      { strokeDashoffset: 0, duration: 1.3, ease: "power2.inOut", scrollTrigger: { trigger: path.closest(".how") ? ".how" : path.parentElement!.parentElement!, start: path.closest(".how") ? "top 40%" : "top 62%" } },
    );
  }

  // story chapters
  const chapters = $$(".chapter");
  const rail = $$(".story__rail li");
  let active = 0;
  const bar = $(".story__progress span");
  ScrollTrigger.create({
    trigger: ".story",
    start: "top top",
    end: "bottom bottom",
    onUpdate: (self) => {
      const x = Math.max(0, Math.min(4, self.progress * 5 - 0.5));
      const i = Math.min(3, Math.floor(x));
      const f = Math.max(0, Math.min(1, (x - i - 0.2) / 0.6));
      particles?.setProgress(i + f * f * (3 - 2 * f));
      bar.style.transform = `scaleX(${self.progress})`;
      const next = Math.round(x);
      if (next !== active) {
        chapters[active].classList.remove("is-on");
        rail[active].classList.remove("is-on");
        active = next;
        chapters[active].classList.add("is-on");
        rail[active].classList.add("is-on");
      }
    },
  });
  ScrollTrigger.create({ trigger: ".story", start: "top 65%", once: true, onEnter: () => particles?.gather() });

  if (!reduced) {
    gsap.from(".world__body", { y: 70, autoAlpha: 0, duration: 1, stagger: 0.15, ease: "power4.out", scrollTrigger: { trigger: ".worlds", start: "top 55%" } });
    gsap.from(".worlds__x", { scale: 0, rotate: -180, duration: 1.1, ease: "back.out(1.6)", scrollTrigger: { trigger: ".worlds", start: "top 40%" } });

    // the swap: two lanes travel in opposite directions
    for (const row of $$(".swap__row")) {
      const distance = () => Math.max(0, row.scrollWidth - document.documentElement.clientWidth);
      const leftward = row.dataset.dir === "-1";
      gsap.fromTo(
        row,
        { x: () => (leftward ? 0 : -distance()) },
        {
          x: () => (leftward ? -distance() : 0),
          ease: "none",
          scrollTrigger: { trigger: ".swap", start: "top 85%", end: "bottom 20%", scrub: 0.8, invalidateOnRefresh: true },
        },
      );
    }
    gsap.to(".swap__arrows", { rotate: 540, svgOrigin: "100 100", ease: "none", scrollTrigger: { trigger: ".swap", start: "top bottom", end: "bottom top", scrub: 1 } });
    gsap.to(".swap__badge text", { rotate: -220, svgOrigin: "100 100", ease: "none", scrollTrigger: { trigger: ".swap", start: "top bottom", end: "bottom top", scrub: 1 } });
  }

  // how it works: horizontal on desktop, swipeable otherwise
  const mm = gsap.matchMedia();
  const how = $(".how");
  mm.add("(min-width: 861px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)", () => {
    how.classList.remove("is-native");
    const track = $(".how__track");
    const distance = () => track.scrollWidth - document.documentElement.clientWidth;
    gsap.to(track, {
      x: () => -distance(),
      ease: "none",
      scrollTrigger: { trigger: ".how__viewport", start: "top top", end: () => `+=${distance()}`, pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1 },
    });
    return () => how.classList.add("is-native");
  });
  if (!matchMedia("(min-width: 861px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)").matches) how.classList.add("is-native");

  ScrollTrigger.create({
    trigger: ".score",
    start: "top 70%",
    once: true,
    onEnter: () => {
      shown.v = 0;
      const fill = $<SVGElement>(".score__fill");
      fill.style.transition = "none";
      fill.style.strokeDashoffset = "100";
      fill.getBoundingClientRect();
      fill.style.transition = "";
      updateScore(1.4);
    },
  });

  if (!reduced) {
    gsap.from(".spot__grid li", { y: 120, rotate: 6, autoAlpha: 0, duration: 1, stagger: 0.12, ease: "power4.out", scrollTrigger: { trigger: ".spot__grid", start: "top 78%" } });
    gsap.fromTo(".journey__bg", { yPercent: -4 }, { yPercent: 4, ease: "none", scrollTrigger: { trigger: ".journey", start: "top bottom", end: "bottom top", scrub: true } });

    const stage = { trigger: ".founders__stage", start: "top 65%", once: true };
    gsap.from(".founders__mark path", { strokeDashoffset: 1, duration: 1.5, stagger: 0.07, ease: "power3.inOut", scrollTrigger: stage });
    gsap.from(".q > *", { y: 44, opacity: 0, duration: 0.9, delay: 0.35, stagger: 0.04, ease: "power4.out", clearProps: "all", scrollTrigger: { ...stage } });

    gsap.fromTo(".before__lines p", { opacity: 0.08, x: -50 }, { opacity: 1, x: 0, stagger: 0.5, ease: "none", scrollTrigger: { trigger: ".before", start: "top 70%", end: "center 45%", scrub: 0.6 } });
    gsap.fromTo(".before img", { yPercent: -7 }, { yPercent: 7, ease: "none", scrollTrigger: { trigger: ".before", start: "top bottom", end: "bottom top", scrub: true } });

    $$(".join h2 span").forEach((line, i) => {
      gsap.fromTo(line, { xPercent: i % 2 ? 24 : -24 }, { xPercent: 0, ease: "none", scrollTrigger: { trigger: ".join", start: "top bottom", end: "top 18%", scrub: 0.7 } });
    });
    gsap.from(".foot__word", { yPercent: 60, ease: "none", scrollTrigger: { trigger: ".foot", start: "top bottom", end: "bottom bottom", scrub: true } });
  }
}

/* ───────── marquee ticker ───────── */
function ticker() {
  const tracks = $$(".ticker__track").map((el) => {
    const unit = el.firstElementChild!;
    for (let i = 0; i < 3; i++) el.append(unit.cloneNode(true));
    return { el, unit: unit as HTMLElement, speed: Number(el.dataset.speed), x: 0 };
  });
  return (dt: number) => {
    if (reduced) return;
    const boost = 1 + Math.min(Math.abs(lenis?.velocity ?? 0) * 0.12, 5);
    for (const t of tracks) {
      const width = t.unit.offsetWidth;
      if (!width) continue;
      t.x = (((t.x - t.speed * 70 * boost * dt) % width) - width) % width;
      t.el.style.transform = `translate3d(${t.x}px, 0, 0)`;
    }
  };
}

/* ───────── boot ───────── */
async function boot() {
  const hero = createHero($(".hero"), reduced);
  let markReady = () => {};
  const curtain = preloader(new Promise<void>((resolve) => (markReady = resolve)));

  // fonts first: wordmark sizing and the particle clock both depend on them
  await Promise.race([
    Promise.all([
      document.fonts.load('900 200px "Anybody Variable"'),
      document.fonts.load('italic 400 60px "Instrument Serif"'),
      document.fonts.ready,
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  const wordmarks = $$("[data-wordmark]").map((el) => createChrome(el, reduced));
  const emblem = createEmblem($("[data-emblem]"), reduced);
  const metal = [...wordmarks, emblem].filter((item) => item !== null);

  const particles = await createParticles($<HTMLCanvasElement>(".story__gl"), reduced);
  if (!particles) $(".story").classList.add("no-gl");

  const moveTicker = ticker();
  const moveCursor = cursor();
  const topos = $$<HTMLCanvasElement>("canvas.topo").map(createTopo);
  const journey = route();
  createFounders($(".founders"), reduced, updateNavTone);
  scrollScenes(hero, particles);
  journey.build();

  // only draw what is on screen
  const visible = new Set<Element>();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
  });
  const heroSection = $(".hero");
  const storyCanvas = $<HTMLCanvasElement>(".story__gl");
  observer.observe(heroSection);
  observer.observe(storyCanvas);
  for (const t of topos) observer.observe(t.canvas);
  for (const item of metal) observer.observe(item.host);

  gsap.ticker.add((time, deltaMs) => {
    const dt = Math.min(deltaMs / 1000, 0.05);
    lenis?.raf(time * 1000);
    if (visible.has(heroSection)) hero?.render(time);
    if (visible.has(storyCanvas)) particles?.render(time, dt);
    for (const t of topos) if (visible.has(t.canvas)) t.render(reduced ? 0.5 + t.canvas.width * 1e-6 : time);
    for (const item of metal) if (visible.has(item.host)) item.render(time);
    moveTicker(dt);
    moveCursor();
  });
  gsap.ticker.lagSmoothing(0);

  let lastY = scrollY;
  const onScroll = () => {
    if (Math.abs(scrollY - lastY) > 6) {
      nav.classList.toggle("is-hidden", scrollY > lastY && scrollY > innerHeight * 0.8 && !menuOpen);
      lastY = scrollY;
    }
    updateNavTone();
    journey.update();
  };
  addEventListener("scroll", onScroll, { passive: true });

  let resizeTimer = 0;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      ScrollTrigger.refresh();
      journey.build();
    }, 180);
  });

  ScrollTrigger.refresh();
  onScroll();
  // the scrollbar is hidden while the preloader locks scrolling, so measure again afterwards
  curtain.gone.then(() => {
    ScrollTrigger.refresh();
    journey.build();
    onScroll();
  });

  if (!reduced) {
    // set the hero's start pose while the curtain still covers it
    const title = wordmarks[0];
    // The SVG lettering only stands in when WebGL is missing. Never animate it next to the chrome:
    // GSAP writes an inline `visibility` that overrides the CSS rule hiding it.
    const flat = title ? null : $(".hero__title .wordmark > svg");
    title?.setIntro(0);
    if (flat) gsap.set(flat, { autoAlpha: 0, y: 40 });
    gsap.set(".hero__row > *", { yPercent: 115 });
    gsap.set(".hero__foot, .nav", { autoAlpha: 0 });
    markReady();
    await curtain.reveal;
    const pose = { intro: 0, rise: 0 };
    const entrance = gsap.timeline()
      .to(pose, { intro: 1, duration: 2.1, ease: "power2.inOut", onUpdate: () => hero?.setIntro(pose.intro) }, 0)
      .to(".hero__row > *", { yPercent: 0, duration: 1, stagger: 0.12, ease: "power4.out" }, 0.7)
      .to(".hero__foot, .nav", { autoAlpha: 1, duration: 0.8 }, 1.1);
    if (title) entrance.to(pose, { rise: 1, duration: 1.7, ease: "none", onUpdate: () => title.setIntro(pose.rise) }, 0.3);
    else entrance.to(flat, { autoAlpha: 1, y: 0, duration: 1.1, ease: "power4.out" }, 0.3);
  }

  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}

boot().catch((error) => {
  // never leave the visitor stuck behind the curtain
  console.error(error);
  document.querySelector(".pre")?.remove();
  lenis?.start();
});
