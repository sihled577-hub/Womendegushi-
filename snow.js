(function () {
  "use strict";

  var canvas = document.getElementById("snow");
  if (!canvas || !canvas.getContext) {
    return;
  }

  var context = canvas.getContext("2d");
  if (!context) {
    return;
  }

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var flakes = [];
  var width = 0;
  var height = 0;
  var lastTime = 0;
  var frameId = null;

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function createFlakes() {
    var count = Math.max(
      28,
      Math.min(72, Math.round((width * height) / 22000)),
    );
    flakes = [];

    for (var index = 0; index < count; index += 1) {
      var radius = Math.random() < 0.16 ? random(2.6, 3.8) : random(1, 2.2);

      flakes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: radius,
        speed: random(12, 24) + radius * 6,
        phase: Math.random() * Math.PI * 2,
        sway: random(4, 14),
        swaySpeed: random(0.25, 0.65),
        alpha: random(0.3, 0.68),
        color: Math.random() < 0.08 ? "#d9b77b" : "#ffffff",
      });
    }
  }

  function draw(now) {
    frameId = null;

    if (document.hidden || reduceMotion.matches) {
      return;
    }

    var delta = (now - lastTime) / 1000;
    if (!isFinite(delta) || delta < 0) {
      delta = 0;
    }
    delta = Math.min(delta, 0.05);
    lastTime = now;

    context.clearRect(0, 0, width, height);
    context.shadowColor = "rgba(30, 42, 36, 0.24)";
    context.shadowBlur = 2;

    for (var index = 0; index < flakes.length; index += 1) {
      var flake = flakes[index];
      flake.phase += flake.swaySpeed * delta;
      flake.y += flake.speed * delta;

      if (flake.y > height + flake.radius * 2) {
        flake.y = -flake.radius * 2;
        flake.x = Math.random() * width;
      }

      context.globalAlpha = flake.alpha;
      context.fillStyle = flake.color;
      context.beginPath();
      context.arc(
        flake.x + Math.sin(flake.phase) * flake.sway,
        flake.y,
        flake.radius,
        0,
        Math.PI * 2,
      );
      context.fill();
    }

    context.globalAlpha = 1;
    context.shadowBlur = 0;
    frameId = window.requestAnimationFrame(draw);
  }

  function stop() {
    if (frameId !== null) {
      window.cancelAnimationFrame(frameId);
      frameId = null;
    }
    context.clearRect(0, 0, width, height);
  }

  function start() {
    if (frameId !== null || document.hidden || reduceMotion.matches) {
      return;
    }
    lastTime = window.performance.now();
    frameId = window.requestAnimationFrame(draw);
  }

  function resize() {
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    createFlakes();
  }

  function handleVisibility() {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  }

  function handleMotionPreference() {
    if (reduceMotion.matches) {
      stop();
    } else {
      start();
    }
  }

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", handleVisibility);

  if (typeof reduceMotion.addEventListener === "function") {
    reduceMotion.addEventListener("change", handleMotionPreference);
  } else if (typeof reduceMotion.addListener === "function") {
    reduceMotion.addListener(handleMotionPreference);
  }

  resize();
  start();
})();
