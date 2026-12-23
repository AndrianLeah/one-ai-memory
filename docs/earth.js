/*
 * One AI Memory, the website: everything engraved in the ground and in the sky, drawn by code so
 * it follows any width: the dug edges of the chambers, the grass, the soil, the wavy borders of the
 * layers, the stars, the galleries of the assistants and the shaft that joins the whole page.
 * From the "Sito" pages of design/one-ai-memory-ui.figcraft.
 *
 * It is all decoration: hidden from assistive technology, never in the way of a click, and never
 * in the layout (every drawing is laid over room the page already has). Without JavaScript the page
 * keeps its texts, its chambers and its colours. Loaded in <head> before main.js, which asks it for
 * two things: the light that runs down a gallery (save) and the horizon of the theme change.
 */
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var WIDE = 1120; // from here up, the desktop layout and its straight shaft
  var root = document.documentElement;
  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

  function still() {
    return !!(motionQuery && motionQuery.matches);
  }

  function each(list, fn) {
    for (var i = 0; i < list.length; i++) fn(list[i], i);
  }

  function svg(tag, attributes, parent) {
    var node = document.createElementNS(NS, tag);
    for (var name in attributes) node.setAttribute(name, attributes[name]);
    if (parent) parent.appendChild(node);
    return node;
  }

  function canvas(className, parent, before) {
    var node = svg("svg", { class: className, "aria-hidden": "true", focusable: "false" });
    if (before) parent.insertBefore(node, parent.firstChild);
    else parent.appendChild(node);
    return node;
  }

  // One decimal is finer than any screen.
  function n(value) {
    return String(Math.round(value * 10) / 10);
  }

  /* ---- the graver ----------------------------------------------------------------------------- */

  // The same numbers at every visit and every redraw: the drawing never changes under the eyes.
  function random(seed) {
    var a = (seed * 2654435761) >>> 0;
    function next() {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next: next,
      between: function (from, to) {
        return from + (to - from) * next();
      }
    };
  }

  // One stroke of the graver: thin, thick, thin.
  function stroke(x, y, length, angle, thickness, bend) {
    var x2 = x + length * Math.cos(angle);
    var y2 = y + length * Math.sin(angle);
    var mx = (x + x2) / 2;
    var my = (y + y2) / 2;
    var nx = -Math.sin(angle);
    var ny = Math.cos(angle);
    return (
      "M" + n(x) + " " + n(y) +
      "Q" + n(mx + nx * (bend + thickness)) + " " + n(my + ny * (bend + thickness)) + " " + n(x2) + " " + n(y2) +
      "Q" + n(mx + nx * (bend - thickness)) + " " + n(my + ny * (bend - thickness)) + " " + n(x) + " " + n(y) + "Z"
    );
  }

  // Grass standing on a line at y.
  function tufts(width, y, seed, tallest) {
    var r = random(seed);
    var d = "";
    for (var x = 0; x < width; x += 5 * r.between(0.5, 1.5)) {
      var swell = 0.5 + 0.5 * Math.sin(x / 57 + seed) * Math.sin(x / 23);
      var height = tallest * 0.25 + tallest * 0.75 * swell * r.next();
      d += stroke(x, y + 2, height, -Math.PI / 2 + r.between(-0.5, 0.5), r.between(0.8, 1.7), r.between(-3, 3));
    }
    return d;
  }

  // Near-horizontal strokes that follow a slow wave. `avoid`: boxes [left, top, right, bottom].
  function soil(width, top, bottom, seed, count, options) {
    var r = random(seed);
    var o = options || {};
    var amp = o.amp === undefined ? 8 : o.amp;
    var d = "";
    for (var i = 0; i < count; i++) {
      var x = r.between(-20, width);
      var u = Math.pow(r.next(), 1 + (o.fade || 0));
      var y = top + (bottom - top) * u;
      var length = r.between(o.min || 14, o.max || 70);
      var angle = 0.1 * Math.cos(x / 150 + seed) + r.between(-0.05, 0.05);
      var thickness = r.between(0.6, 1.5) * (1.15 - 0.6 * u);
      var bend = r.between(-1.5, 1.5);
      y += amp * Math.sin(x / 150 + seed);
      if (hits(o.avoid, x, y, length)) continue;
      d += stroke(x, y, length, angle, thickness, bend);
    }
    return d;
  }

  function hits(boxes, x, y, length) {
    return (boxes || []).some(function (box) {
      return x + length > box[0] && x < box[2] && y > box[1] && y < box[3];
    });
  }

  function wave(width, y, amp, seed, step) {
    var points = [];
    for (var x = 0; x < width + step; x += step) {
      points.push([
        x,
        y + amp * (Math.sin(x / 170 + seed) + 0.5 * Math.sin(x / 61 + seed * 2.3) + 0.2 * Math.sin(x / 23 + seed))
      ]);
    }
    return points;
  }

  function line(points) {
    return (
      "M" +
      points
        .map(function (point) {
          return n(point[0]) + " " + n(point[1]);
        })
        .join("L")
    );
  }

  // The area between a wave and a straight line at y.
  function band(points, y) {
    return line(points) + "L" + n(points[points.length - 1][0]) + " " + n(y) + "L0 " + n(y) + "Z";
  }

  /* ---- chambers: the strokes standing around the dug edge ------------------------------------- */

  function digging(box, seed, round) {
    // [step, shortest, longest, distance from the edge]
    var small = box.radius < 50;
    var size = round ? [5, 4, 11, 4] : small ? [5, 8, 18, 6] : [5, 10, 26, 8];
    var rad = box.radius;
    var quarter = (Math.PI * rad) / 2;

    // One side or corner: `at(s)` gives the point and the outward angle s px along it.
    function run(length, salt, at) {
      var r = random(seed * 13 + salt);
      var d = "";
      for (var s = 0; s < length; s += size[0] * r.between(0.6, 1.4)) {
        var p = at(s);
        var gap = size[3] + r.between(-1, 2);
        var long = r.between(size[1], size[2]) * (0.6 + 0.4 * Math.pow(Math.sin(s / 31 + salt), 2));
        d += stroke(
          p[0] + gap * Math.cos(p[2]), p[1] + gap * Math.sin(p[2]), long,
          p[2] + r.between(-0.22, 0.22) + 0.35, r.between(0.7, 1.6), r.between(-2, 2)
        );
      }
      return d;
    }
    function corner(cx, cy, from) {
      return function (s) {
        var a = from + s / rad;
        return [cx + rad * Math.cos(a), cy + rad * Math.sin(a), a];
      };
    }
    var w = box.width;
    var tall = Math.max(0, box.height - 2 * rad);
    var wide = Math.max(0, w - 2 * rad);
    return {
      top:
        run(quarter, 1, corner(rad, rad, Math.PI)) +
        run(wide, 2, function (s) { return [rad + s, 0, -Math.PI / 2]; }) +
        run(quarter, 3, corner(w - rad, rad, -Math.PI / 2)),
      sides:
        run(tall, 4, function (s) { return [w, rad + s, 0]; }) +
        run(tall, 5, function (s) { return [0, rad + s, Math.PI]; }),
      // Measured from the bottom edge, so a chamber that grows only carries it down.
      bottom:
        run(quarter, 6, corner(w - rad, -rad, 0)) +
        run(wide, 7, function (s) { return [w - rad - s, 0, Math.PI / 2]; }) +
        run(quarter, 8, corner(rad, -rad, Math.PI / 2))
    };
  }

  function drawChamber(el) {
    var width = el.offsetWidth;
    var height = el.offsetHeight;
    if (!width || !height) return;
    var state = el.earth || (el.earth = {});
    if (state.width === width && state.height === height) return;
    if (!state.svg) {
      state.svg = canvas("dug", el);
      state.top = svg("path", {}, state.svg);
      state.sides = svg("path", {}, state.svg);
      state.bottom = svg("path", {}, state.svg);
    }
    var radius = parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 0;
    var round = radius >= height / 2;
    var d = digging(
      { width: width, height: height, radius: Math.min(radius, height / 2, width / 2) },
      Number(el.getAttribute("data-dug")) || 1, round
    );
    if (state.width !== width) {
      state.top.setAttribute("d", d.top);
      state.bottom.setAttribute("d", d.bottom);
    }
    state.sides.setAttribute("d", d.sides);
    state.bottom.setAttribute("transform", "translate(0 " + height + ")");
    state.width = width;
    state.height = height;
  }

  /* ---- the ground, the soil, the borders of the layers, the night ----------------------------- */

  function drawGround(el, width, wide) {
    var node = el.earth || (el.earth = canvas("ground-art", el));
    var points = wave(width, 0, wide ? 3 : 2, 1, wide ? 24 : 13);
    node.textContent = "";
    svg("path", { class: "ground-soil", d: band(points, 72) }, node);
    svg("path", { class: "ground-line", d: line(points) }, node);
    svg("path", {
      d: tufts(width, 0, 4, wide ? 20 : 14) + soil(width, 6, 60, 5, width * 0.29, { amp: 3, min: 8, max: 40, fade: 0.8 })
    }, node);
  }

  // Quiet strokes at the foot of each section, where nothing is written; around the memory they
  // fill the ground on both sides of the chamber.
  function drawSoil(section, i, width, wide) {
    var node = section.earth || (section.earth = canvas("soil", section, true));
    node.textContent = "";
    if (section.getAttribute("data-soil") !== "memory") {
      svg("path", {
        d: wide
          ? soil(width, 12, 100, 9 + i, width * 0.12, { max: 70 })
          : soil(width, 12, 60, 60 + i, width * 0.15, { amp: 4, min: 10, max: 44 })
      }, node);
      return;
    }
    var chamber = section.querySelector(".chamber");
    var box = within(chamber, section);
    var height = section.offsetHeight;
    var top = wide ? box.top - 70 : box.top - 30;
    var avoid = [[box.left - 50, box.top - 50, box.right + 50, box.bottom + (wide ? 54 : 34)]];
    if (wide) avoid.push([width / 2 - 200, 0, width / 2 + 200, box.top]);
    svg("path", {
      d: soil(width, top, height - 12, 8, (width * (height - top)) / 1400, { avoid: avoid, max: wide ? 70 : 44 })
    }, node);
  }

  var EDGES = [[3, 9], [7, 10], [5, 11], [9, 10], [9, 10], [12, 8]]; // seed and height of each border

  function drawEdge(el, i, width, wide) {
    var node = el.earth || (el.earth = canvas("edge", el, true));
    var shape = EDGES[i % EDGES.length];
    var points = wave(width, 24, wide ? shape[1] : shape[1] * 0.55, shape[0], wide ? 24 : 13);
    node.textContent = "";
    svg("path", { class: "edge-fill", d: band(points, 49) }, node);
    svg("path", { class: "edge-line", d: line(points) }, node);
    el.classList.add("has-edge");
  }

  // Veins in the layers of ink and in the rock, clear of what is written there.
  function drawVeins(el, i, width, wide) {
    var node = el.veins || (el.veins = canvas("veins", el, true));
    var height = el.offsetHeight;
    var rock = el.classList.contains("rock");
    node.textContent = "";
    if (rock) {
      var tall = wide ? 100 : 76;
      svg("path", { d: soil(width, 16, tall, 41, width * 0.18, { amp: wide ? 6 : 4, fade: 0.4 }) }, node);
      svg("path", { d: soil(width, height - tall, height - 16, 42, width * 0.15, { amp: wide ? 6 : 4 }) }, node);
      return;
    }
    if (!wide) return;
    // A layer that opens has veins only outside the page's column; the others after their words.
    var row = within(el.querySelector(".today-row"), el);
    var words = within(el.querySelector(".today-text"), el);
    var clear = el.querySelector(".today-body") ? row.right + 24 : Math.max(words.right, width / 2) + 200;
    var avoid = [[el.querySelector(".today-body") ? row.left - 24 : 0, 0, clear, height]];
    svg("path", { d: soil(width, 14, height - 14, 31 + i, (width * height) / 540, { avoid: avoid, amp: 6 }) }, node);
  }

  function star(x, y, size) {
    var k = size * 0.22;
    return (
      "M" + n(x) + " " + n(y - size) + "L" + n(x + k) + " " + n(y - k) + "L" + n(x + size) + " " + n(y) +
      "L" + n(x + k) + " " + n(y + k) + "L" + n(x) + " " + n(y + size) + "L" + n(x - k) + " " + n(y + k) +
      "L" + n(x - size) + " " + n(y) + "L" + n(x - k) + " " + n(y - k) + "Z"
    );
  }

  // Stars in six groups, so they can light up one group after another; none behind a word.
  function drawNight(el, i, width) {
    var node = el.earth || (el.earth = canvas("stars", el));
    var sky = el.parentNode;
    var height = sky.offsetHeight;
    var r = random(5 + i * 10);
    var groups = ["", "", "", "", "", ""];
    var avoid = [];
    each(sky.querySelectorAll("[data-sky-copy] > *, .squirrel, .moon"), function (part) {
      var box = within(part, sky);
      avoid.push([box.left - 20, box.top - 12, box.right + 20, box.bottom + 12]);
    });
    var count = Math.round((width * height) / 17500);
    for (var k = 0, tries = 0; k < count && tries < 4000; tries++) {
      var x = r.between(16, width - 16);
      var y = r.between(i ? 40 : 12, height - 28);
      if (hits(avoid, x, y, 0)) continue;
      groups[k % 6] += star(x, y, [2.2, 2.8, 3.4, 6, 8][Math.floor(r.next() * 5)]);
      k++;
    }
    node.textContent = "";
    each(groups, function (d) {
      svg("path", { d: d }, node);
    });
  }

  // An element's box inside another one (their borders included), free of any running animation
  // that only moves it by a few pixels.
  function within(el, parent) {
    var a = el.getBoundingClientRect();
    var b = parent.getBoundingClientRect();
    return {
      left: a.left - b.left, top: a.top - b.top, right: a.right - b.left, bottom: a.bottom - b.top,
      width: a.width, height: a.height, x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2
    };
  }

  /* ---- galleries: from each assistant down to the memory -------------------------------------- */

  var galleries = {};
  var opened = false;

  function drawGalleries(section, wide) {
    var node = section.galleries || (section.galleries = canvas("galleries", section));
    node.textContent = "";
    galleries = {};
    var chamber = within(section.querySelector(".chamber"), section);
    if (!wide) {
      // The strip has a gallery under each name (styles.css); they all fall into this last one.
      galleries.all = svg("path", { class: "gallery gallery-all", d: "M" + n(chamber.x) + " 204L" + n(chamber.x) + " " + n(chamber.top + 2) }, node);
      return;
    }
    var entries = [];
    each(section.querySelectorAll(".entry-list:not(.entry-copy) .entry"), function (entry) {
      entries.push({ el: entry, x: within(entry, section).x });
    });
    entries.sort(function (a, b) {
      return a.x - b.x;
    });
    each(entries, function (entry, i) {
      var x = entry.x;
      var to = chamber.x + (i - (entries.length - 1) / 2) * 18;
      var key = entry.el.getAttribute("data-entry");
      var end = chamber.top;
      var path = svg("path", {
        class: "gallery",
        "data-ink": key,
        d: "M" + n(x) + " -2L" + n(x) + " 140C" + n(x) + " 300 " + n(to) + " " + n(end - 170) + " " + n(to) + " " + n(end + 4)
      }, node);
      galleries[key] = path;
      if (!opened && !still() && path.animate) {
        var length = path.getTotalLength();
        path.setAttribute("stroke-dasharray", length + " " + (length + 20));
        path.animate(
          { strokeDashoffset: [length + 12, 0] },
          { duration: 600, delay: 80 * i, easing: "cubic-bezier(.6,0,.2,1)", fill: "backwards" }
        );
      }
    });
    opened = true;
  }

  // An assistant saves: a light runs down its gallery and reaches the memory after `ms`.
  function save(who, ms) {
    var path = galleries[who] || galleries.all;
    if (!path || still() || !path.animate) return;
    var length = path.getTotalLength();
    var light = path.cloneNode();
    light.setAttribute("class", "gallery-light");
    light.setAttribute("stroke-dasharray", "28 " + (length + 60));
    path.parentNode.appendChild(light);
    light.animate({ strokeDashoffset: [28, -length] }, { duration: ms, easing: "cubic-bezier(.6,0,.2,1)", fill: "both" }).onfinish = function () {
      if (light.parentNode) light.parentNode.removeChild(light);
    };
  }

  /* ---- the shaft: one line from the memory to the last chamber -------------------------------- */

  // A path along these corners, each rounded by `radius` (less where there is no room). It comes
  // back with its length measured along the way, so the page knows how much of it lies above a
  // given height without asking the browser.
  function route(points, radius) {
    var d = "M" + n(points[0][0]) + " " + n(points[0][1]);
    var track = [[0, points[0][1]]];
    var length = 0;
    var last = points[0];

    function walk(to) {
      length += Math.hypot(to[0] - last[0], to[1] - last[1]);
      track.push([length, to[1]]);
      last = to;
    }
    for (var i = 1; i < points.length; i++) {
      var p = points[i];
      var next = points[i + 1];
      if (!next) {
        d += "L" + n(p[0]) + " " + n(p[1]);
        walk(p);
        break;
      }
      var before = Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]);
      var after = Math.hypot(next[0] - p[0], next[1] - p[1]);
      var ra = Math.min(radius, i === 1 ? before : before / 2);
      var rb = Math.min(radius, i === points.length - 2 ? after : after / 2);
      var a = toward(p, points[i - 1], ra);
      var b = toward(p, next, rb);
      var c1 = toward(p, points[i - 1], ra * 0.26);
      var c2 = toward(p, next, rb * 0.26);
      d += "L" + n(a[0]) + " " + n(a[1]) + "C" + n(c1[0]) + " " + n(c1[1]) + " " + n(c2[0]) + " " + n(c2[1]) + " " + n(b[0]) + " " + n(b[1]);
      walk(a);
      for (var t = 0.125; t <= 1; t += 0.125) {
        var u = 1 - t;
        walk([
          u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0],
          u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1]
        ]);
      }
    }
    return { d: d, track: track, length: length };
  }

  // From one chamber down to the next one: a single soft S.
  function slope(from, to) {
    var middle = n((from[0] + to[0]) / 2);
    return {
      kind: "shaft",
      d: "M" + n(from[0]) + " " + n(from[1]) + "C" + middle + " " + n(from[1]) + " " + middle + " " + n(to[1]) + " " + n(to[0]) + " " + n(to[1]),
      track: [[0, from[1]], [Math.hypot(to[0] - from[0], to[1] - from[1]) * 1.06, to[1]]],
      length: Math.hypot(to[0] - from[0], to[1] - from[1]) * 1.06
    };
  }

  function toward(from, to, distance) {
    var length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return [from[0] + ((to[0] - from[0]) / length) * distance, from[1] + ((to[1] - from[1]) / length) * distance];
  }

  // Every stretch of the shaft for the page as it is laid out now.
  function plan(main, wide) {
    function at(selector) {
      var el = main.querySelector(selector);
      return el && within(el, main);
    }
    var width = main.clientWidth;
    var cx = width / 2;
    var wrap = at("#difference .wrap");
    var memory = at(".memory-chamber");
    var found = at(".diff-with .chamber");
    var unsure = at(".diff-without .chamber");
    var decide = at(".proposal");
    var never = at(".who-not");
    var faq = at(".faq");
    var story = [];
    each(main.querySelectorAll(".stage > .chamber"), function (el) {
      story.push(within(el, main));
    });
    var steps = [];
    each(main.querySelectorAll(".step-art"), function (el) {
      steps.push(within(el, main));
    });
    var niches = [];
    each(main.querySelectorAll(".niche"), function (el) {
      niches.push(within(el, main));
    });
    var parts = [];
    function add(kind, points, radius) {
      var part = route(points, radius);
      part.kind = kind;
      parts.push(part);
    }

    if (wide) {
      var left = wrap.left - 32;
      var right = wrap.right + 32;
      var turn = never.top - 48;
      var back = at(".resume-note").bottom + 64;
      add("shaft", [[cx, memory.bottom - 6], [cx, turn], [left, turn], [left, steps[0].y], [steps[0].left + 6, steps[0].y]], 78);
      add("shaft", [[cx, found.top + 140], [cx, found.top + 188], [found.left + 6, found.top + 188]], 46);
      each(niches, function (niche) {
        add("shaft", [[cx, niche.y], [niche.x < cx ? niche.x + 22 : niche.x - 22, niche.y]], 0);
      });
      each(steps.slice(0, -1), function (step, i) {
        var next = steps[i + 1];
        parts.push(slope([step.right - 6, step.y], [next.left + 6, next.y]));
      });
      var end = steps[steps.length - 1];
      add("shaft", [[end.right - 6, end.y], [right, end.y], [right, back], [cx, back], [cx, faq.top + 6]], 78);
      add("closed", [[decide.right - 2, decide.y], [cx, decide.y]], 0);
      add("chatgpt", [[-12, decide.y], [decide.left + 6, decide.y]], 0);
      return parts;
    }

    // Narrow screens: behind the titles in the middle, along the edge where a room stays cut off.
    var lane = Math.max(8, wrap.left / 2);
    var far = width - lane;
    var inks = at("#inks");
    add("shaft", [[cx, memory.bottom - 6], [cx, unsure.top - 16], [far, unsure.top - 16], [far, found.top - 44], [cx, found.top - 44], [cx, found.top + 6]], 32);
    add("shaft", [[cx, found.bottom - 6], [cx, story[0].top - 28], [far, story[0].top - 28], [far, story[1].y], [story[1].right - 6, story[1].y]], 32);
    var first = niches[0];
    add("shaft", [
      [story[1].left + 6, story[1].y], [lane, story[1].y], [lane, inks.top - 48], [cx, inks.top - 48],
      [cx, decide.top - 30], [far, decide.top - 30], [far, decide.bottom + 52], [cx, decide.bottom + 52],
      [cx, first.top - 14], [first.x, first.top - 14], [first.x, never.top - 40], [lane, never.top - 40],
      [lane, never.bottom + 40], [cx, never.bottom + 40], [cx, faq.top + 6]
    ], 32);
    add("closed", [[cx, decide.bottom - 6], [cx, decide.bottom + 52]], 0);
    add("chatgpt", [[-12, decide.y], [decide.left + 6, decide.y]], 0);
    return parts;
  }

  var shaft = { svg: null, parts: [], frame: 0, top: 0, key: "" };

  function drawShaft(main, wide) {
    var parts = plan(main, wide);
    var key = parts
      .map(function (part) {
        return part.d;
      })
      .join("|");
    shaft.top = main.getBoundingClientRect().top + window.scrollY;
    if (key === shaft.key) return;
    var dug = shaft.parts;
    shaft.key = key;
    if (!shaft.svg) shaft.svg = canvas("shaft", main, true);
    // The same stretches keep how far they were dug: a resize or an opened answer digs nothing again.
    each(parts, function (part, i) {
      var old = dug.length === parts.length ? dug[i] : null;
      part.path = old ? old.path : svg("path", {}, shaft.svg);
      part.path.setAttribute("class", "shaft-" + part.kind);
      part.path.setAttribute("d", part.d);
      part.path.setAttribute("pathLength", n(part.length));
      part.share = old ? old.shown / old.length : 0;
      part.shown = -1;
    });
    if (dug.length !== parts.length) {
      each(dug, function (old) {
        shaft.svg.removeChild(old.path);
      });
    }
    shaft.parts = parts;
    dig(true);
  }

  // How much of a stretch lies above a given height.
  function reach(part, y) {
    var track = part.track;
    if (y >= track[track.length - 1][1]) return part.length;
    if (y <= track[0][1]) return 0;
    var i = 1;
    while (track[i][1] <= y) i++;
    var from = track[i - 1];
    var to = track[i];
    return from[0] + ((to[0] - from[0]) * (y - from[1])) / (to[1] - from[1] || 1);
  }

  // The shaft digs itself as the page scrolls, down to seven tenths of the window, and what is dug
  // stays dug. No timer: a stretch only closes the distance to where the scroll has brought it.
  function dig(now) {
    var whole = still() || shaft.whole;
    var tip = window.scrollY - shaft.top + window.innerHeight * 0.72;
    if (window.scrollY + window.innerHeight >= root.scrollHeight - 4) tip = Infinity;
    var moving = false;
    each(shaft.parts, function (part) {
      var target = whole ? part.length : Math.max(reach(part, tip), (part.share || 0) * part.length);
      part.share = target / part.length;
      var shown = part.shown < 0 || now ? target : part.shown + (target - part.shown) * 0.16;
      if (Math.abs(target - shown) < 1) shown = target;
      if (shown !== part.shown) {
        part.shown = shown;
        part.path.style.visibility = shown > 0.5 ? "" : "hidden";
        if (shown >= part.length) part.path.removeAttribute("stroke-dasharray");
        else part.path.setAttribute("stroke-dasharray", n(shown) + " " + n(part.length + 40));
      }
      if (shown !== target) moving = true;
    });
    return moving;
  }

  function step() {
    shaft.frame = 0;
    if (dig(false)) shaft.frame = window.requestAnimationFrame(step);
  }

  function follow() {
    if (!shaft.frame) shaft.frame = window.requestAnimationFrame(step);
  }

  /* ---- the horizon of the theme change (main.js moves it) -------------------------------------- */

  // The border between night (above) and day (below), engraved like the border of a layer: two last
  // layers of light, the ember and the glow of the sunset. `points` is the line between the two,
  // the one the new theme is cut along: the layers cover the cut.
  function horizon(width) {
    var wide = width >= WIDE;
    var layer = wide ? 44 : 28;
    var amp = wide ? 9 : 5;
    var top = 48 + amp * 2;
    var cut = top + layer;
    var height = cut + layer + amp * 2 + 4;
    var el = document.createElement("div");
    var node = canvas("horizon-art", el);
    var step = wide ? 24 : 13;
    var night = wave(width + 24, top, amp, 3, step);
    var points = wave(width + 24, cut, amp, 7, step);
    var day = wave(width + 24, cut + layer, amp, 5, step);
    el.className = "horizon";
    el.setAttribute("aria-hidden", "true");
    el.style.height = height + "px";
    function between(a, b) {
      return line(a) + "L" + line(b.slice().reverse()).slice(1) + "Z";
    }
    svg("path", { class: "horizon-ember", d: between(night, points) }, node);
    svg("path", { class: "horizon-glow", d: between(points, day) }, node);
    svg("path", { class: "horizon-line", d: line(points) }, node);
    svg("path", { class: "horizon-line", d: line(day) }, node);
    svg("path", { class: "horizon-line horizon-night", d: line(night) }, node);
    svg("path", { d: soil(width, top - 34, top - 12, 5, width * 0.09, { amp: amp }) }, node);
    return { el: el, points: points, height: height };
  }

  /* ---- drawing it all --------------------------------------------------------------------------- */

  var drawnWidth = 0;
  var drawnHeights = "";

  function draw() {
    var main = document.getElementById("main");
    if (!main) return;
    var width = root.clientWidth;
    var wide = width >= WIDE;
    var memory = document.querySelector("[data-soil='memory']");

    // What depends on the width alone, or on a height that changed with the texts.
    var heights = "";
    each(document.querySelectorAll("[data-sky], [data-veins], .memory"), function (el) {
      heights += el.offsetHeight + " ";
    });
    var fresh = width !== drawnWidth;
    if (fresh) {
      each(document.querySelectorAll("[data-ground]"), function (el) {
        drawGround(el, width, wide);
      });
      each(document.querySelectorAll("[data-edge]"), function (el, i) {
        drawEdge(el, i, width, wide);
      });
      each(document.querySelectorAll("[data-soil]:not([data-soil='memory'])"), function (el, i) {
        drawSoil(el, i, width, wide);
      });
    }
    if (fresh || heights !== drawnHeights) {
      if (memory) {
        drawSoil(memory, 0, width, wide);
        drawGalleries(memory, wide);
      }
      each(document.querySelectorAll("[data-night]"), function (el, i) {
        drawNight(el, i, width);
      });
      each(document.querySelectorAll("[data-veins]"), function (el, i) {
        drawVeins(el, i, width, wide);
      });
    }
    drawnWidth = width;
    drawnHeights = heights;
    each(document.querySelectorAll("[data-dug]"), drawChamber);
    if (memory) drawShaft(main, wide);
  }

  var queued = 0;
  function redraw() {
    if (queued) return;
    queued = window.requestAnimationFrame(function () {
      queued = 0;
      draw();
    });
  }

  function start() {
    draw();
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", redraw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
    if ("ResizeObserver" in window) {
      var observer = new ResizeObserver(redraw);
      observer.observe(document.getElementById("main") || document.body);
      each(document.querySelectorAll("[data-dug]"), function (el) {
        observer.observe(el);
      });
    }
    // On paper the whole shaft shows.
    window.addEventListener("beforeprint", function () {
      shaft.whole = true;
      dig(true);
    });
    if (motionQuery && motionQuery.addEventListener) {
      motionQuery.addEventListener("change", function () {
        dig(true);
      });
    }
  }

  window.oneAiMemoryEarth = { save: save, horizon: horizon };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
