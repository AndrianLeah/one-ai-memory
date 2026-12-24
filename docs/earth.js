/*
 * One AI Memory, the website: what is engraved in the ground and in the sky, drawn by code so it
 * follows any width: the dug edge of the memory, the grass, the wavy borders of the layers, the
 * stars, and the thin lines from the assistants to the memory. From the "Sito" pages of
 * design/one-ai-memory-ui.figcraft.
 *
 * It is all decoration: hidden from assistive technology, never in the way of a click, and never
 * in the layout (every drawing is laid over room the page already has). Without JavaScript the page
 * keeps its texts, its panels and its colours. Loaded in <head> before main.js, which asks it for
 * two things: the light that runs down a line (save) and the horizon of the theme change.
 */
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var WIDE = 1120; // from here up, the desktop layout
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

  // Near-horizontal strokes that follow a slow wave.
  function soil(width, top, bottom, seed, count, amp) {
    var r = random(seed);
    var d = "";
    for (var i = 0; i < count; i++) {
      var x = r.between(-20, width);
      var u = r.next();
      var y = top + (bottom - top) * u + amp * Math.sin(x / 150 + seed);
      var angle = 0.1 * Math.cos(x / 150 + seed) + r.between(-0.05, 0.05);
      d += stroke(x, y, r.between(14, 70), angle, r.between(0.6, 1.5) * (1.15 - 0.6 * u), r.between(-1.5, 1.5));
    }
    return d;
  }

  // Is this point inside one of the boxes [left, top, right, bottom]?
  function hits(boxes, x, y) {
    return boxes.some(function (box) {
      return x > box[0] && x < box[2] && y > box[1] && y < box[3];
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

  /* ---- the ground, the borders of the layers, the night --------------------------------------- */

  function drawGround(el, width, wide) {
    var node = el.earth || (el.earth = canvas("ground-art", el));
    var points = wave(width, 0, wide ? 3 : 2, 1, wide ? 24 : 13);
    node.textContent = "";
    svg("path", { class: "ground-soil", d: band(points, 72) }, node);
    svg("path", { class: "ground-line", d: line(points) }, node);
    svg("path", {
      d: tufts(width, 0, 4, wide ? 20 : 14)
    }, node);
  }

  // The top of the rock and of the last sky: one slow wave, nothing on it.
  function drawEdge(el, i, width, wide) {
    var node = el.earth || (el.earth = canvas("edge", el, true));
    var points = [];
    var step = wide ? 24 : 13;
    for (var x = 0; x < width + step; x += step) {
      points.push([x, 24 + (wide ? 6 : 4) * Math.sin(x / (wide ? 115 : 58) + 5 * i)]);
    }
    node.textContent = "";
    svg("path", { d: band(points, 49) }, node);
    el.classList.add("has-edge");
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
      if (hits(avoid, x, y)) continue;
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

  /* ---- the lines: from each assistant down to the memory -------------------------------------- */

  var lines = [];
  var opened = false;

  // One line for each assistant, in the order they stand. Where they don't all fit they go by in a
  // strip, and the lines follow it.
  function drawLines(section) {
    var strip = section.querySelector(".entries");
    if (!lines.length) {
      var node = canvas("lines", section);
      each(section.querySelectorAll(".entry"), function (entry) {
        var name = entry.getAttribute("data-entry");
        lines.push({ entry: entry, name: name, path: svg("path", { class: "line", "data-ink": name }, node) });
      });
      strip.addEventListener("scroll", follow, { passive: true });
    }
    placeLines(section);
    if (opened) return;
    opened = true;
    if (still()) return;
    each(lines, function (line, i) {
      if (!line.path.animate) return;
      var length = line.path.getTotalLength();
      line.path.animate(
        { strokeDasharray: ["0 " + length, length + " 0"] },
        { duration: 600, delay: 60 * i, easing: "cubic-bezier(.6,0,.2,1)", fill: "backwards" }
      );
    });
  }

  function placeLines(section) {
    var chamber = within(section.querySelector(".chamber"), section);
    var width = section.clientWidth;
    var from = within(section.querySelector(".entry-list"), section).bottom + 8;
    var to = chamber.top;
    var step = width >= WIDE ? 20 : 12;
    each(lines, function (line) {
      line.x = within(line.entry, section).x;
    });
    lines.sort(function (a, b) {
      return a.x - b.x;
    });
    each(lines, function (line, i) {
      var x = line.x;
      var end = chamber.x + (i - (lines.length - 1) / 2) * step;
      var bend = (to - from) * 0.56;
      line.path.setAttribute(
        "d",
        "M" + n(x) + " " + n(from) + "C" + n(x) + " " + n(from + bend) + " " + n(end) + " " + n(to - bend * 1.14) + " " + n(end) + " " + n(to)
      );
      line.path.classList.toggle("is-away", x < 0 || x > width);
    });
  }

  var following = 0;
  function follow() {
    if (following) return;
    following = window.requestAnimationFrame(function () {
      following = 0;
      placeLines(document.querySelector(".memory"));
    });
  }

  // An assistant saves: a light runs down its line and reaches the memory after `ms`.
  function save(who, ms) {
    each(lines, function (line) {
      if (line.name !== who || still() || !line.path.animate) return;
      var length = line.path.getTotalLength();
      var light = line.path.cloneNode();
      light.setAttribute("class", "line-light" + (line.path.classList.contains("is-away") ? " is-away" : ""));
      light.setAttribute("stroke-dasharray", "0.1 " + (length + 60));
      line.path.parentNode.appendChild(light);
      light.animate({ strokeDashoffset: [0, -length] }, { duration: ms, easing: "cubic-bezier(.6,0,.2,1)", fill: "both" }).onfinish = function () {
        if (light.parentNode) light.parentNode.removeChild(light);
      };
    });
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
    svg("path", { d: soil(width, top - 34, top - 12, 5, width * 0.09, amp) }, node);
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
    var memory = document.querySelector(".memory");

    // What depends on the width alone, or on a height that changed with the texts.
    var heights = "";
    each(document.querySelectorAll("[data-sky], .entry-list, .memory"), function (el) {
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
    }
    if (fresh || heights !== drawnHeights) {
      if (memory) drawLines(memory);
      each(document.querySelectorAll("[data-night]"), function (el, i) {
        drawNight(el, i, width);
      });
    }
    drawnWidth = width;
    drawnHeights = heights;
    each(document.querySelectorAll("[data-dug]"), drawChamber);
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
    window.addEventListener("resize", redraw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
    if ("ResizeObserver" in window) {
      var observer = new ResizeObserver(redraw);
      observer.observe(document.getElementById("main") || document.body);
      each(document.querySelectorAll("[data-dug]"), function (el) {
        observer.observe(el);
      });
    }
  }

  window.oneAiMemoryEarth = { save: save, horizon: horizon };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
