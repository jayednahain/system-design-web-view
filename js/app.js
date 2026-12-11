/* ==========================================================================
   app.js — makes the page work. Reads content from levels.js.
   Plain JavaScript, no libraries, no build step.

   Sections:
   1. Setup & constants     5. Explanation panel
   2. Small helpers         6. Request-dot animation
   3. Load simulation       7. Navigation & saved progress
   4. Diagram drawing       8. Start
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- 1. Setup & constants ---------- */

  var course = window.SystemDesignCourse;
  if (!course) {
    document.body.insertAdjacentHTML("afterbegin", "<p style='padding:20px'>Could not load js/levels.js. Keep the js folder next to index.html.</p>");
    return;
  }

  var LEVELS = course.levels;
  var SVG_NS = "http://www.w3.org/2000/svg";
  var STORAGE_KEY = "system-design-course:done";

  var COLORS = {
    idle: "#5b5e6b",
    ok: "#3ccf91",
    busy: "#ff9f43",
    hot: "#ff4d5e",
    request: "#f2c14e",
    response: "#e8ecf5"
  };

  var BUSY_AT = 0.7;              // load share where a part turns orange
  var DOT_SPEED = 230;            // pixels per second
  var OVERLOAD_SLOWDOWN = 0.3;    // dots crawl into an overloaded part
  var MAX_DOTS = 170;             // keeps old phones smooth

  var el = {
    levelNumber: byId("level-number"),
    segments: byId("segments"),
    title: byId("level-title"),
    scale: byId("level-scale"),
    edges: byId("layer-edges"),
    nodes: byId("layer-nodes"),
    dots: byId("layer-dots"),
    traffic: byId("traffic"),
    trafficValue: byId("traffic-value"),
    bottleneck: byId("bottleneck"),
    prev: byId("prev"),
    next: byId("next"),
    panel: byId("panel"),
    steps: byId("steps"),
    practice: byId("practice"),
    diagram: byId("diagram")
  };

  var state = {
    index: 0,            // current level number
    level: LEVELS[0],
    traffic: 20,         // requests per second
    load: {},            // node id -> requests per second
    passRatio: 1,        // share of traffic the rate limiter lets through
    nodesById: {},
    dots: [],
    spawnCarry: 0,
    lastFrame: 0,
    done: loadProgress()
  };

  var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- 2. Small helpers ---------- */

  function byId(id) { return document.getElementById(id); }

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

  /** Slider (0–100) to requests/second on a log scale: 10 … ~3,000. */
  function sliderToTraffic(value) {
    var t = 10 * Math.pow(10, value / 40);
    if (t >= 1000) return Math.round(t / 50) * 50;
    if (t >= 100) return Math.round(t / 10) * 10;
    return Math.round(t);
  }

  function trafficToSlider(traffic) {
    return Math.round(40 * Math.log10(traffic / 10));
  }

  function shareOf(node) {
    return node.capacity ? state.load[node.id] / node.capacity : 0;
  }

  function colorOf(node) {
    if (!node.capacity) return COLORS.idle;
    var share = shareOf(node);
    if (share < BUSY_AT) return COLORS.ok;
    if (share < 1) return COLORS.busy;
    return COLORS.hot;
  }

  function percent(share) {
    if (share > 0 && share < 0.01) return "<1%";
    return Math.round(share * 100) + "%";
  }

  /* ---------- 3. Load simulation ---------- */

  /**
   * Works out how many requests/second reach each part.
   * Each route carries traffic × weight. A rate limiter lets through at most
   * its capacity; everything after it gets the reduced flow.
   */
  function computeLoad() {
    var level = state.level;
    var load = {};
    level.nodes.forEach(function (n) { load[n.id] = 0; });

    var limiter = level.nodes.filter(function (n) { return n.kind === "limit"; })[0];
    var arriving = 0;
    if (limiter) {
      level.routes.forEach(function (r) {
        if (r.path.indexOf(limiter.id) !== -1) arriving += state.traffic * r.weight;
      });
    }
    state.passRatio = limiter && arriving > limiter.capacity ? limiter.capacity / arriving : 1;

    level.routes.forEach(function (route) {
      var flow = state.traffic * route.weight;
      route.path.forEach(function (id) {
        load[id] += flow;
        if (limiter && id === limiter.id) flow *= state.passRatio;
      });
    });

    state.load = load;
  }

  /** The part closest to (or over) its limit. */
  function findBottleneck() {
    var worst = null;
    var worstShare = 0;
    state.level.nodes.forEach(function (n) {
      var s = shareOf(n);
      if (n.capacity && s > worstShare) { worst = n; worstShare = s; }
    });
    return { node: worst, share: worstShare };
  }

  /* ---------- 4. Diagram drawing ---------- */

  /** SVG markup for one kind of part, centred on 0,0. */
  var SHAPES = {
    users: function () {
      return [-16, 0, 16].map(function (x) {
        return '<circle cx="' + x + '" cy="-10" r="6" fill="#cfd2dc"/>' +
               '<path d="M' + (x - 9) + ' 10q9-16 18 0z" fill="#cfd2dc"/>';
      }).join("");
    },
    server: function (c) {
      return '<rect x="-36" y="-24" width="72" height="48" rx="7" fill="#1b1c22" stroke="' + c + '" stroke-width="2"/>' +
        [-12, 0, 12].map(function (y) { return '<rect x="-26" y="' + (y - 3) + '" width="40" height="6" rx="2" fill="#2e3039"/>'; }).join("") +
        '<circle cx="24" cy="0" r="4" fill="' + c + '"/>';
    },
    db: function (c) {
      return '<path d="M-28-16v34a28 9 0 0 0 56 0v-34" fill="#22232a" stroke="' + c + '" stroke-width="2"/>' +
        '<ellipse cx="0" cy="-16" rx="28" ry="9" fill="#2c2d35" stroke="' + c + '" stroke-width="2"/>' +
        '<path d="M-28 1a28 9 0 0 0 56 0" fill="none" stroke="#3a3c46"/>';
    },
    cache: function (c) {
      return '<rect x="-30" y="-22" width="60" height="44" rx="8" fill="#22232a" stroke="' + c + '" stroke-width="2"/>' +
        '<path d="M4-15-9 3h8l-4 13 14-18h-8z" fill="' + COLORS.request + '"/>';
    },
    lb: function (c) {
      return '<polygon points="-34,0 -18,-24 18,-24 34,0 18,24 -18,24" fill="#1b1c22" stroke="' + c + '" stroke-width="2"/>' +
        '<path d="M-14 0h10M-4 0l14-10M-4 0h14M-4 0l14 10" stroke="#cfd2dc" stroke-width="2" fill="none" stroke-linecap="round"/>';
    },
    queue: function (c) {
      return '<rect x="-42" y="-17" width="84" height="34" rx="7" fill="#1b1c22" stroke="' + c + '" stroke-width="2"/>' +
        [-30, -14, 2, 18].map(function (x, i) {
          return '<rect x="' + x + '" y="-9" width="12" height="18" rx="2" fill="' + (i < 3 ? COLORS.response : "#2e3039") + '"/>';
        }).join("");
    },
    cdn: function (c) {
      return '<circle r="25" fill="#1b1c22" stroke="' + c + '" stroke-width="2"/>' +
        '<ellipse rx="11" ry="25" fill="none" stroke="#6d7180"/>' +
        '<path d="M-25 0h50M-21-12h42M-21 12h42" stroke="#6d7180" fill="none"/>';
    },
    limit: function (c) {
      return '<path d="M0-27 24-17v18q0 18-24 28-24-10-24-28v-18z" fill="#1b1c22" stroke="' + c + '" stroke-width="2"/>' +
        '<path d="M-9-4h18M-9 5h18" stroke="#cfd2dc" stroke-width="3" stroke-linecap="round"/>';
    },
    monitor: function () {
      return '<rect x="-38" y="-22" width="76" height="44" rx="7" fill="#1b1c22" stroke="' + COLORS.idle + '" stroke-width="2"/>' +
        '<polyline points="-28,8 -16,8 -10,-10 -2,14 6,-4 12,4 28,4" fill="none" stroke="' + COLORS.ok + '" stroke-width="2"/>';
    }
  };

  /** Lines between parts. Drawn once per level. */
  function drawEdges() {
    var level = state.level;
    var byIdMap = state.nodesById;
    var seen = {};
    var html = "";

    level.routes.forEach(function (route) {
      for (var i = 0; i < route.path.length - 1; i++) {
        var key = route.path[i] + ">" + route.path[i + 1];
        if (seen[key]) continue;
        seen[key] = true;
        html += line(byIdMap[route.path[i]], byIdMap[route.path[i + 1]], false);
      }
    });
    (level.extraEdges || []).forEach(function (pair) {
      html += line(byIdMap[pair[0]], byIdMap[pair[1]], true);
    });

    el.edges.innerHTML = html;
  }

  function line(a, b, dashed) {
    return '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" ' +
      (dashed ? 'stroke="#50535f" stroke-width="1.5" stroke-dasharray="5 5"' : 'stroke="#2c2e37" stroke-width="2"') + '/>';
  }

  /** Parts with their colour and load bar. Redrawn when traffic changes. */
  function drawNodes() {
    el.nodes.innerHTML = state.level.nodes.map(function (n) {
      var color = colorOf(n);
      var shape = SHAPES[n.kind] ? SHAPES[n.kind](color) : "";
      var barTop = n.kind === "cdn" ? -36 : n.kind === "limit" ? -37 : -34;
      var labelY = n.kind === "cdn" ? 44 : 42;
      var bar = "";
      if (n.capacity) {
        var width = (56 * clamp(shareOf(n), 0, 1)).toFixed(1);
        bar = '<rect x="-28" y="' + barTop + '" width="56" height="4" rx="2" fill="#262831"/>' +
              '<rect x="-28" y="' + barTop + '" width="' + width + '" height="4" rx="2" fill="' + color + '"/>';
      }
      return '<g transform="translate(' + n.x + ' ' + n.y + ')">' + shape + bar +
        '<text class="label" y="' + labelY + '">' + n.label + '</text>' +
        (n.sublabel ? '<text class="sublabel" y="' + (labelY + 14) + '">' + n.sublabel + '</text>' : "") +
        '</g>';
    }).join("");
  }

  /* ---------- 5. Explanation panel ---------- */

  var PLAY_ICON = '<svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true"><rect width="34" height="24" rx="6" fill="#ff3b3b"/><path d="M13 7v10l9-5z" fill="#fff"/></svg>';

  function renderPanel() {
    var l = state.level;
    var html =
      '<p class="panel__lead">' + l.story + '</p>' +
      '<h3>Live load at this traffic</h3><div class="meters" id="meters"></div>' +
      '<div class="callout callout--break"><h3>What breaks next</h3><p>' + l.breaks + '</p></div>' +
      '<div class="callout callout--gain"><h3>' + (l.gainTitle || "What this level gives you") + '</h3><p>' + l.gain + '</p></div>' +
      (l.warn ? '<div class="callout callout--warn"><h3>Watch out (often missed)</h3><p>' + l.warn + '</p></div>' : "") +
      '<h3>Resources used</h3><div class="resources">' +
        l.resources.map(function (r) { return '<div><b>' + r[0] + '</b>' + r[1] + '</div>'; }).join("") + '</div>' +
      '<h3>New words</h3><dl class="words">' +
        l.words.map(function (w) { return '<div><dt>' + w[0] + '</dt><dd>' + w[1] + '</dd></div>'; }).join("") + '</dl>' +
      '<h3>Watch</h3><div class="videos">' +
        l.videos.map(function (v) {
          return '<a class="video" href="' + v[2] + '" target="_blank" rel="noopener">' + PLAY_ICON +
                 '<span>' + v[0] + '<small>' + v[1] + ' · YouTube</small></span></a>';
        }).join("") + '</div>' +
      '<label class="done"><input type="checkbox" id="done-box"' + (state.done[state.index] ? " checked" : "") + '> I can explain this level</label>';

    el.panel.innerHTML = html;
    byId("done-box").addEventListener("change", function (e) {
      state.done[state.index] = e.target.checked;
      saveProgress();
      renderSteps();
    });
  }

  function renderMeters() {
    var meters = byId("meters");
    if (!meters) return;
    var html = state.level.nodes.filter(function (n) { return n.capacity; }).map(function (n) {
      var share = shareOf(n);
      return '<div class="meter"><span>' + n.label + '</span>' +
        '<div class="meter__bar"><i style="width:' + Math.min(100, share * 100).toFixed(1) + '%;background:' + colorOf(n) + '"></i></div>' +
        '<b>' + percent(share) + '</b></div>';
    }).join("");
    if (state.passRatio < 1) {
      html += '<p class="meters__rejected">' + Math.round((1 - state.passRatio) * 100) + '% of API requests rejected with 429</p>';
    }
    meters.innerHTML = html;
  }

  function renderTrafficStatus() {
    el.trafficValue.textContent = state.traffic.toLocaleString("en-US") + " requests / s";
    var b = findBottleneck();
    if (b.share >= 1) {
      el.bottleneck.textContent = "Overloaded: " + b.node.label + " (" + percent(b.share) + ")";
      el.bottleneck.style.color = COLORS.hot;
    } else if (b.share >= BUSY_AT) {
      el.bottleneck.textContent = "Busiest: " + b.node.label + " (" + percent(b.share) + ")";
      el.bottleneck.style.color = COLORS.busy;
    } else {
      el.bottleneck.textContent = "All parts fine";
      el.bottleneck.style.color = COLORS.ok;
    }
  }

  /** Everything that depends on the traffic number. */
  function onTrafficChange() {
    computeLoad();
    drawNodes();
    renderMeters();
    renderTrafficStatus();
  }

  /* ---------- 6. Request-dot animation ---------- */

  /** Pick a route at random, weighted by its share of traffic. */
  function pickRoute() {
    var roll = Math.random();
    var sum = 0;
    var routes = state.level.routes;
    for (var i = 0; i < routes.length; i++) {
      sum += routes[i].weight;
      if (roll <= sum) return routes[i];
    }
    return routes[routes.length - 1];
  }

  function spawnDot() {
    var route = pickRoute();
    var points = route.path.map(function (id) { return state.nodesById[id]; });
    var limiterAt = -1;
    points.forEach(function (p, i) { if (p.kind === "limit") limiterAt = i; });

    var rejected = limiterAt > 0 && Math.random() > state.passRatio;
    var path = rejected ? points.slice(0, limiterAt + 1) : points.slice();
    var turnAt = path.length - 1;                       // where request becomes response
    if (!rejected && !route.oneWay) {
      path = path.concat(points.slice(0, -1).reverse()); // travel back to the user
    }

    var circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("r", "4");
    circle.setAttribute("fill", COLORS.request);
    el.dots.appendChild(circle);

    state.dots.push({ path: path, turnAt: turnAt, segment: 0, progress: 0, el: circle, rejected: rejected, opacity: 1 });
  }

  function removeDot(i) {
    state.dots[i].el.remove();
    state.dots.splice(i, 1);
  }

  function stepDot(dot, i, seconds) {
    // Finished its path
    if (dot.segment >= dot.path.length - 1) {
      if (dot.rejected) {                      // fade out in red at the limiter
        dot.opacity -= seconds * 2.5;
        dot.el.setAttribute("fill", COLORS.hot);
        dot.el.setAttribute("opacity", Math.max(0, dot.opacity));
        if (dot.opacity <= 0) removeDot(i);
      } else {
        removeDot(i);
      }
      return;
    }

    var from = dot.path[dot.segment];
    var to = dot.path[dot.segment + 1];
    var length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    var heading = dot.segment < dot.turnAt ? to : from;   // the part being entered
    var slow = heading.capacity && state.load[heading.id] > heading.capacity ? OVERLOAD_SLOWDOWN : 1;

    dot.progress += seconds * DOT_SPEED * slow / length;
    if (dot.progress >= 1) {
      dot.progress = 0;
      dot.segment++;
      if (dot.segment === dot.turnAt && !dot.rejected) {
        dot.el.setAttribute("fill", COLORS.response);
        dot.el.setAttribute("r", "3");
      }
      return;
    }
    dot.el.setAttribute("cx", (from.x + (to.x - from.x) * dot.progress).toFixed(1));
    dot.el.setAttribute("cy", (from.y + (to.y - from.y) * dot.progress).toFixed(1));
  }

  function frame(time) {
    var seconds = Math.min(0.05, (time - (state.lastFrame || time)) / 1000);
    state.lastFrame = time;

    if (!document.hidden) {
      var perSecond = Math.min(34, 2 + state.traffic / 12);   // visual rate, not real traffic
      state.spawnCarry += perSecond * seconds;
      while (state.spawnCarry >= 1 && state.dots.length < MAX_DOTS) {
        spawnDot();
        state.spawnCarry--;
      }
      if (state.spawnCarry >= 1) state.spawnCarry = 0;

      for (var i = state.dots.length - 1; i >= 0; i--) stepDot(state.dots[i], i, seconds);
    }
    window.requestAnimationFrame(frame);
  }

  /* ---------- 7. Navigation & saved progress ---------- */

  function loadProgress() {
    try { return JSON.parse(window.localStorage.getItem(STORAGE_KEY)) || {}; }
    catch (e) { return {}; }   // storage blocked (private mode, file:// in some browsers)
  }

  function saveProgress() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.done)); }
    catch (e) { /* progress just won't be remembered */ }
  }

  function plainTitle(level) { return level.title.replace(/<\/?b>/g, ""); }

  function renderSteps() {
    el.steps.innerHTML = LEVELS.map(function (l, i) {
      return '<button type="button" data-level="' + i + '" class="' + (i === state.index ? "is-current" : "") + '">' +
        '<small>Level ' + i + (state.done[i] ? ' · <span class="tick">✓ done</span>' : "") + '</small>' + plainTitle(l) + '</button>';
    }).join("");
    el.segments.innerHTML = LEVELS.map(function (l, i) {
      return '<button type="button" data-level="' + i + '" class="' + (i <= state.index ? "is-on" : "") + '" aria-label="Level ' + i + ': ' + plainTitle(l) + '"></button>';
    }).join("");
  }

  function goToLevel(index, updateUrl) {
    state.index = clamp(index, 0, LEVELS.length - 1);
    state.level = LEVELS[state.index];
    state.traffic = state.level.traffic;
    state.nodesById = {};
    state.level.nodes.forEach(function (n) { state.nodesById[n.id] = n; });

    // Clear old dots
    state.dots = [];
    el.dots.innerHTML = "";

    el.traffic.value = trafficToSlider(state.traffic);
    el.levelNumber.textContent = "LEVEL " + state.index + " / " + (LEVELS.length - 1);
    el.title.innerHTML = state.level.title;
    el.scale.textContent = state.level.scale;
    el.prev.disabled = state.index === 0;
    el.next.disabled = state.index === LEVELS.length - 1;

    drawEdges();
    renderPanel();
    onTrafficChange();
    renderSteps();

    if (updateUrl !== false && window.history && history.replaceState) {
      history.replaceState(null, "", "#level-" + state.index);
    }
  }

  function levelFromHash() {
    var match = /^#level-(\d+)$/.exec(window.location.hash);
    return match ? Number(match[1]) : null;
  }

  function bindEvents() {
    el.traffic.addEventListener("input", function (e) {
      state.traffic = sliderToTraffic(Number(e.target.value));
      onTrafficChange();
    });

    el.prev.addEventListener("click", function () { goToLevel(state.index - 1); });
    el.next.addEventListener("click", function () {
      goToLevel(state.index + 1);
      if (window.innerWidth < 900) el.diagram.scrollIntoView({ block: "start" });
    });

    function onLevelButton(e) {
      var button = e.target.closest("button[data-level]");
      if (button) goToLevel(Number(button.getAttribute("data-level")));
      return button;
    }
    el.segments.addEventListener("click", onLevelButton);
    el.steps.addEventListener("click", function (e) {
      if (onLevelButton(e)) window.scrollTo(0, 0);
    });

    document.addEventListener("keydown", function (e) {
      var tag = e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowRight") goToLevel(state.index + 1);
      if (e.key === "ArrowLeft") goToLevel(state.index - 1);
    });

    window.addEventListener("hashchange", function () {
      var level = levelFromHash();
      if (level !== null && level !== state.index) goToLevel(level, false);
    });
  }

  /* ---------- 8. Start ---------- */

  el.practice.innerHTML = course.practice.map(function (p) {
    return '<li><a href="' + p[1] + '" target="_blank" rel="noopener">' + p[0] + '</a></li>';
  }).join("");

  bindEvents();
  var startLevel = levelFromHash();
  goToLevel(startLevel === null ? 0 : startLevel, false);
  if (!reducedMotion) window.requestAnimationFrame(frame);
})();
