/*!
 * CeyaraWave WaveSDK — 音波渲染 SDK（零依赖，UMD）
 * 读取 CeyaraWave 编辑器导出的配置（{ live, history, savedAt }），在任意页面渲染同款波形。
 * 浏览器：window.WaveSDK；CommonJS：module.exports。
 *
 * Copyright 2026 flameleo11
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * 商业合作（定制开发 / 专属技术支持）：flameleo11@163.com
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WaveSDK = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------- 默认参数（与编辑器 DEFAULTS / HIST_DEFAULTS 一致） ---------------- */
  var LIVE_DEFAULTS = {
    barCount: 64,
    barWidth: 0.62,
    radius: 6,
    minHeight: 3,
    padding: 24,
    gain: 1.8,
    attack: 0.55,
    release: 0.18,
    peakHold: 0.45,
    peakFall: 1.6,
    idle: 0.12,
    freqFrom: 90,
    freqTo: 8000,
    logFreq: true,
    useMax: true,
    colorTop: '#7dd3fc',
    colorBottom: '#6366f1',
    gradDir: 'both',
    glow: 10,
    bgAlpha: 0.55,
    peaks: true,
    reflection: true,
    reflectionRatio: 0.55,
    reflectionSkew: 0,
    reflectionAlpha: 0.3,
    reflectionFade: 0.7,
    mirror: true,
    grid: true,
    padZero: true,
    padZeroFade: true
  };

  var HIST_DEFAULTS = {
    type: 'ecg',
    barCount: 48,
    speed: 180,
    gain: 2.4,
    smooth: 0.35,
    lineWidth: 1.5,
    leftPad: 0,
    rightPad: 0,
    barWidth: 2,
    barGap: 2,
    barRatio: 0.55,
    barMode: 'px',
    zoom: 0.9,
    color: '#4ade80',
    grid: true,
    marks: true,
    idleBeat: true,
    padZero: true,
    padZeroFade: true,
    glow: true
  };

  var HIST_TYPES = ['ecg', 'wave', 'bars', 'area', 'mirror', 'dots', 'line'];

  /* 悬浮 / 透明 / 拖拽（与具体波形样式无关，作用于挂载后的画布） */
  var OVERLAY_DEFAULTS = {
    floating: false,
    draggable: false,
    locked: false,
    opacity: 1,
    transparent: false,
    width: 320,
    height: 150,
    x: 24,
    y: 24
  };

  /* 数值收敛范围：与编辑器滑杆 min/max 对应 */
  var NUM_LIVE = {
    barCount: [8, 128], barWidth: [0.2, 1], radius: [0, 12], minHeight: [1, 24],
    padding: [0, 160], gain: [0.2, 8], attack: [0.05, 0.95], release: [0.02, 0.6],
    peakHold: [0, 2], peakFall: [0.2, 6], idle: [0, 0.6], freqFrom: [20, 2000],
    freqTo: [1000, 16000], glow: [0, 30], bgAlpha: [0, 1], reflectionRatio: [0.1, 1],
    reflectionSkew: [-30, 30], reflectionAlpha: [0, 1], reflectionFade: [0, 1]
  };
  var NUM_HIST = {
    barCount: [8, 96], speed: [30, 600], gain: [0.3, 8], smooth: [0, 0.95],
    lineWidth: [0.8, 5], leftPad: [0, 50], rightPad: [0, 50], barWidth: [1, 8],
    barGap: [0, 20], barRatio: [0.15, 1], zoom: [0.3, 1.6]
  };
  var BOOL_LIVE = ['logFreq', 'useMax', 'peaks', 'reflection', 'mirror', 'grid', 'padZero', 'padZeroFade'];
  var BOOL_HIST = ['grid', 'marks', 'idleBeat', 'padZero', 'padZeroFade', 'glow'];
  var NUM_OVERLAY = {
    opacity: [0, 1], width: [40, 2000], height: [30, 1200], x: [-4000, 4000], y: [-4000, 4000]
  };
  var BOOL_OVERLAY = ['floating', 'draggable', 'locked', 'transparent'];

  /* ---------------- 工具函数 ---------------- */
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function toNumber(value, range, fallback) {
    var num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    if (range) num = clamp(num, range[0], range[1]);
    return num;
  }

  function isHex(value) {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  }

  function hexAlpha(hex, alpha) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function mix(c1, c2, t) {
    var p = function (c) {
      return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    };
    var a = p(c1);
    var b = p(c2);
    var r = [0, 1, 2].map(function (i) {
      return Math.round(a[i] + (b[i] - a[i]) * t);
    });
    return 'rgb(' + r.join(',') + ')';
  }

  function copyObject(obj) {
    var out = {};
    Object.keys(obj).forEach(function (k) { out[k] = obj[k]; });
    return out;
  }

  /* 悬浮配置只保留显式写出的合法字段，便于与运行时状态增量合并 */
  function sanitizeOverlay(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var out = {};
    var k;
    for (k in NUM_OVERLAY) {
      if (Object.prototype.hasOwnProperty.call(NUM_OVERLAY, k) && src[k] !== undefined) {
        var num = Number(src[k]);
        if (Number.isFinite(num)) out[k] = clamp(num, NUM_OVERLAY[k][0], NUM_OVERLAY[k][1]);
      }
    }
    BOOL_OVERLAY.forEach(function (key) {
      if (typeof src[key] === 'boolean') out[key] = src[key];
    });
    return out;
  }

  /* 外部配置校验与收敛：类型不对或超出范围的字段保守忽略 */
  function sanitizeConfig(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var srcLive = src.live && typeof src.live === 'object' ? src.live : {};
    var srcHist = src.history && typeof src.history === 'object' ? src.history : {};
    var live = copyObject(LIVE_DEFAULTS);
    var history = copyObject(HIST_DEFAULTS);
    var k;

    for (k in NUM_LIVE) {
      if (Object.prototype.hasOwnProperty.call(NUM_LIVE, k)) {
        live[k] = toNumber(srcLive[k], NUM_LIVE[k], live[k]);
      }
    }
    live.barCount = Math.round(live.barCount);
    live.radius = Math.round(live.radius);
    live.minHeight = Math.round(live.minHeight);

    BOOL_LIVE.forEach(function (key) {
      if (typeof srcLive[key] === 'boolean') live[key] = srcLive[key];
    });
    if (isHex(srcLive.colorTop)) live.colorTop = srcLive.colorTop;
    if (isHex(srcLive.colorBottom)) live.colorBottom = srcLive.colorBottom;
    if (['vertical', 'horizontal', 'both'].indexOf(srcLive.gradDir) >= 0) live.gradDir = srcLive.gradDir;

    for (k in NUM_HIST) {
      if (Object.prototype.hasOwnProperty.call(NUM_HIST, k)) {
        history[k] = toNumber(srcHist[k], NUM_HIST[k], history[k]);
      }
    }
    history.barCount = Math.round(history.barCount);

    BOOL_HIST.forEach(function (key) {
      if (typeof srcHist[key] === 'boolean') history[key] = srcHist[key];
    });
    if (HIST_TYPES.indexOf(srcHist.type) >= 0) history.type = srcHist.type;
    if (['px', 'ratio'].indexOf(srcHist.barMode) >= 0) history.barMode = srcHist.barMode;
    if (isHex(srcHist.color)) history.color = srcHist.color;

    return { live: live, history: history, overlay: sanitizeOverlay(src.overlay) };
  }

  function beatShape(p) {
    var g = function (mu, sigma) {
      return Math.exp(-Math.pow(p - mu, 2) / (2 * sigma * sigma));
    };
    return (
      0.12 * g(0.31, 0.02) +
      -0.09 * g(0.442, 0.006) +
      1.0 * g(0.465, 0.0045) +
      -0.24 * g(0.488, 0.007) +
      0.2 * g(0.62, 0.03)
    );
  }

  function nowSeconds() {
    return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  }

  /* ---------------- 画布尺寸 ---------------- */
  /* 返回 CSS 尺寸；容器模式会创建并插入 canvas */
  function resolveCanvas(target) {
    var canvas = null;
    var created = false;
    if (typeof target === 'string') {
      target = document.querySelector(target);
    }
    if (!target) throw new Error('WaveSDK.mount: 找不到目标元素');
    if (target.tagName && target.tagName.toUpperCase() === 'CANVAS') {
      canvas = target;
    } else {
      canvas = document.createElement('canvas');
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      target.appendChild(canvas);
      created = true;
    }
    var ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('WaveSDK.mount: 无法获取 Canvas 2D 上下文');
    return { canvas: canvas, ctx: ctx, created: created };
  }

  /* ---------------- 实例 ---------------- */
  function mount(target, options) {
    options = options || {};
    var part = options.part === 'history' ? 'history' : 'live';
    var pixelRatioCap = toNumber(options.pixelRatioCap, [1, 4], 2);
    var el = resolveCanvas(target);
    var canvas = el.canvas;
    var ctx = el.ctx;
    var inst = null;

    var cfg = {
      live: copyObject(LIVE_DEFAULTS),
      history: copyObject(HIST_DEFAULTS)
    };

    /* 悬浮 / 透明 / 拖拽状态：配置、options.overlay 与运行时方法共同维护 */
    var overlay = copyObject(OVERLAY_DEFAULTS);
    mergeOverlay(options.overlay);
    var dragState = null;

    var cssW = 0;
    var cssH = 0;
    var dpr = 1;
    var rafId = 0;
    var destroyed = false;
    var ro = null;
    var lastFrame = nowSeconds() * 1000;
    var readyResolve = null;
    var ready = new Promise(function (resolve) { readyResolve = resolve; });
    var loadToken = 0;

    /* 实时（live）状态 */
    var values = [];
    var peaks = [];
    var peakTimes = [];
    var level = 0;

    /* 历史（history）状态 */
    var hbuf = [];
    var hacc = 0;
    var hval = 0;
    var manualHistory = false;

    /* 音频状态 */
    var mode = options.mode === 'audio' ? 'audio' : 'idle';
    var audioCtx = null;
    var analyser = null;
    var sourceNode = null;
    var ownsCtx = false;
    var mediaNodeCache = typeof WeakMap === 'function' ? new WeakMap() : null;
    var freqData = null;
    var timeData = null;

    var effectiveDpr = function () {
      var ratio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
      return Math.min(pixelRatioCap, ratio);
    };

    /* 判断 canvas 的 CSS 尺寸是否由 width/height 属性驱动：
       临时改 1px 观察布局是否跟随，若是则冻结 CSS 尺寸，避免 DPR 递归放大 */
    (function guardIntrinsicSize() {
      if (!canvas.style.width) {
        var w0 = canvas.width;
        canvas.width = w0 + 1;
        var rw = canvas.getBoundingClientRect().width;
        canvas.width = w0;
        if (Math.abs(rw - (w0 + 1)) < 0.5) canvas.style.width = w0 + 'px';
      }
      if (!canvas.style.height) {
        var h0 = canvas.height;
        canvas.height = h0 + 1;
        var rh = canvas.getBoundingClientRect().height;
        canvas.height = h0;
        if (Math.abs(rh - (h0 + 1)) < 0.5) canvas.style.height = h0 + 'px';
      }
    }());

    /* 记录挂载前的行内样式与位置，关闭悬浮时原样恢复 */
    var overlayBase = {
      position: canvas.style.position,
      left: canvas.style.left,
      top: canvas.style.top,
      width: canvas.style.width,
      height: canvas.style.height,
      zIndex: canvas.style.zIndex,
      cursor: canvas.style.cursor,
      borderRadius: canvas.style.borderRadius
    };
    var overlayHome = { parent: canvas.parentNode, next: canvas.nextSibling, detached: false };

    function resetLive() {
      var n = cfg.live.barCount;
      values = new Array(n).fill(0);
      peaks = new Array(n).fill(0);
      peakTimes = new Array(n).fill(0);
    }
    resetLive();

    function resetHistoryBuffer() {
      var cols = Math.max(32, Math.round(cssW));
      if (hbuf.length !== cols) {
        hbuf = new Array(cols).fill(0);
        hacc = 0;
      }
    }

    function resize(force) {
      var rect = canvas.getBoundingClientRect();
      var w = rect.width;
      var h = rect.height;
      if ((!w || !h) && canvas.parentElement) {
        var pr = canvas.parentElement.getBoundingClientRect();
        if (!w) w = pr.width;
        if (!h) h = pr.height;
      }
      w = Math.max(1, w);
      h = Math.max(1, h);
      var nextDpr = effectiveDpr();
      if (!force && Math.abs(w - cssW) < 0.5 && Math.abs(h - cssH) < 0.5 && nextDpr === dpr) return;
      cssW = w;
      cssH = h;
      dpr = nextDpr;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (values.length !== cfg.live.barCount) resetLive();
      resetHistoryBuffer();
    }

    /* ---------------- 悬浮 / 透明 / 拖拽 ---------------- */
    function mergeOverlay(raw) {
      var clean = sanitizeOverlay(raw);
      Object.keys(clean).forEach(function (key) { overlay[key] = clean[key]; });
    }

    /* needResize：尺寸相关变化（悬浮开关、宽高）后重算画布 */
    function applyOverlay(needResize) {
      canvas.style.opacity = String(overlay.opacity);

      if (overlay.floating) {
        if (!overlayHome.detached) {
          overlayHome.parent = canvas.parentNode;
          overlayHome.next = canvas.nextSibling;
          overlayHome.detached = true;
          if (document.body && canvas.parentNode !== document.body) document.body.appendChild(canvas);
        }
        canvas.style.position = 'fixed';
        canvas.style.left = overlay.x + 'px';
        canvas.style.top = overlay.y + 'px';
        canvas.style.width = overlay.width + 'px';
        canvas.style.height = overlay.height + 'px';
        canvas.style.zIndex = '2147483000';
        canvas.style.borderRadius = '12px';
        canvas.style.cursor = overlay.draggable && !overlay.locked ? 'grab' : 'default';
      } else {
        if (overlayHome.detached) {
          if (overlayHome.parent) overlayHome.parent.insertBefore(canvas, overlayHome.next);
          overlayHome.detached = false;
        }
        canvas.style.position = overlayBase.position;
        canvas.style.left = overlayBase.left;
        canvas.style.top = overlayBase.top;
        canvas.style.width = overlayBase.width;
        canvas.style.height = overlayBase.height;
        canvas.style.zIndex = overlayBase.zIndex;
        canvas.style.borderRadius = overlayBase.borderRadius;
        canvas.style.cursor = overlayBase.cursor;
      }

      if (needResize) resize(true);
    }

    function onPointerDown(e) {
      if (!overlay.floating || !overlay.draggable || overlay.locked) return;
      if (e.button !== undefined && e.button !== 0) return;
      dragState = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: overlay.x, oy: overlay.y };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      canvas.style.cursor = 'grabbing';
      e.preventDefault();
    }

    function onPointerMove(e) {
      if (!dragState || e.pointerId !== dragState.id) return;
      var maxX = Math.max(0, (window.innerWidth || 0) - 48);
      var maxY = Math.max(0, (window.innerHeight || 0) - 48);
      overlay.x = clamp(dragState.ox + (e.clientX - dragState.sx), 0, maxX);
      overlay.y = clamp(dragState.oy + (e.clientY - dragState.sy), 0, maxY);
      canvas.style.left = overlay.x + 'px';
      canvas.style.top = overlay.y + 'px';
    }

    function onPointerUp(e) {
      if (!dragState || e.pointerId !== dragState.id) return;
      dragState = null;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      canvas.style.cursor = overlay.draggable && !overlay.locked ? 'grab' : 'default';
    }

    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    /* ---------------- 音频接入 ---------------- */
    function isMediaElement(src) {
      return typeof HTMLMediaElement !== 'undefined' && src instanceof HTMLMediaElement;
    }

    function isAudioContext(src) {
      return Boolean(src) && typeof src.createAnalyser === 'function' && typeof src.sampleRate === 'number';
    }

    function isAnalyser(src) {
      return Boolean(src) && typeof src.getByteFrequencyData === 'function' && Boolean(src.context);
    }

    function teardownAudio() {
      if (sourceNode) {
        try { sourceNode.disconnect(); } catch (e) { /* 忽略已断开 */ }
        sourceNode = null;
      }
      if (ownsCtx && audioCtx) {
        try {
          var closing = audioCtx.close();
          if (closing && typeof closing.catch === 'function') closing.catch(function () { /* 忽略 */ });
        } catch (e) { /* 忽略 */ }
      }
      audioCtx = null;
      analyser = null;
      freqData = null;
      timeData = null;
      ownsCtx = false;
    }

    function prepareAnalyser(node) {
      node.fftSize = 2048;
      node.smoothingTimeConstant = 0;
      node.minDecibels = -95;
      node.maxDecibels = -8;
      analyser = node;
      freqData = new Uint8Array(node.frequencyBinCount);
      timeData = new Uint8Array(node.fftSize);
    }

    function setupAudio(source) {
      if (!source) return;
      teardownAudio();

      if (isAnalyser(source)) {
        // 直接复用调用方已有的 AnalyserNode，不拥有其 AudioContext
        audioCtx = source.context;
        prepareAnalyser(source);
      } else if (isAudioContext(source)) {
        // 传入 AudioContext：在里面新建 AnalyserNode，调用方可通过 inst.analyser 接线
        audioCtx = source;
        prepareAnalyser(audioCtx.createAnalyser());
      } else {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) throw new Error('WaveSDK: 当前环境不支持 Web Audio');
        audioCtx = new Ctor();
        ownsCtx = true;
        prepareAnalyser(audioCtx.createAnalyser());

        if (typeof source.getAudioTracks === 'function' && typeof audioCtx.createMediaStreamSource === 'function') {
          // MediaStream（麦克风 / 系统声音）
          sourceNode = audioCtx.createMediaStreamSource(source);
          sourceNode.connect(analyser);
        } else if (isMediaElement(source)) {
          // HTMLMediaElement：复用缓存节点，避免同一元素重复创建抛错
          var cached = mediaNodeCache ? mediaNodeCache.get(source) : null;
          if (cached && cached.ctx === audioCtx) {
            sourceNode = cached.node;
          } else {
            sourceNode = audioCtx.createMediaElementSource(source);
            if (mediaNodeCache) mediaNodeCache.set(source, { ctx: audioCtx, node: sourceNode });
          }
          sourceNode.connect(analyser);
          // 不接 destination 会让媒体元素静音，这里保持原声输出
          sourceNode.connect(audioCtx.destination);
        }
      }

      if (audioCtx && audioCtx.state === 'suspended' && audioCtx.resume) {
        try {
          var resuming = audioCtx.resume();
          if (resuming && typeof resuming.catch === 'function') resuming.catch(function () { /* 静默失败 */ });
        } catch (e) { /* 忽略 */ }
      }
    }

    /* ---------------- 频谱 / 电平 ---------------- */
    function binForFreq(hz) {
      var live = cfg.live;
      var nyquist = (audioCtx ? audioCtx.sampleRate : 48000) / 2;
      var bins = analyser ? analyser.frequencyBinCount : 1024;
      return Math.max(0, Math.min(bins - 1, Math.round((hz / nyquist) * bins)));
    }

    function readTargets() {
      var live = cfg.live;
      var n = live.barCount;
      var targets = new Array(n).fill(0);
      if (!analyser) {
        // 空闲单波：公式与编辑器完全一致
        var t = nowSeconds();
        var speed = Math.max(20, cfg.history.speed || 180);
        var period = Math.max(1.2, cssW / speed);
        var phase = (t % period) / period;
        var center = n + 4 - phase * (n + 8);
        var sigma = Math.max(1.6, n * 0.06);
        for (var i = 0; i < n; i += 1) {
          var d = i - center;
          targets[i] = Math.max(0, live.idle * Math.exp(-(d * d) / (2 * sigma * sigma)));
        }
        return targets;
      }

      analyser.getByteFrequencyData(freqData);
      var fromBin = binForFreq(live.freqFrom);
      var toBin = Math.max(fromBin + 1, binForFreq(live.freqTo));

      for (var j = 0; j < n; j += 1) {
        var a;
        var b;
        if (live.logFreq) {
          var lo = Math.log(fromBin + 1);
          var hi = Math.log(toBin + 1);
          var t0 = j / n;
          var t1 = (j + 1) / n;
          a = Math.round(Math.exp(lo + (hi - lo) * t0)) - 1;
          b = Math.round(Math.exp(lo + (hi - lo) * t1)) - 1;
        } else {
          var span = (toBin - fromBin) / n;
          a = Math.round(fromBin + span * j);
          b = Math.round(fromBin + span * (j + 1));
        }
        a = Math.max(0, Math.min(freqData.length - 1, a));
        b = Math.max(a + 1, Math.min(freqData.length, b));
        var sum = 0;
        var max = 0;
        for (var k = a; k < b; k += 1) {
          sum += freqData[k];
          if (freqData[k] > max) max = freqData[k];
        }
        var raw = live.useMax ? max : sum / Math.max(1, b - a);
        targets[j] = Math.min(1, Math.pow(raw / 255, 0.85) * live.gain);
      }
      return targets;
    }

    function updateLevel() {
      if (!analyser) {
        level *= 0.92;
        return;
      }
      analyser.getByteTimeDomainData(timeData);
      var sum = 0;
      for (var i = 0; i < timeData.length; i += 1) {
        var v = (timeData[i] - 128) / 128;
        sum += v * v;
      }
      var rms = Math.sqrt(sum / timeData.length);
      level = level * 0.6 + Math.min(1, rms * 4) * 0.4;
    }

    /* ---------------- 通用绘制 ---------------- */
    function drawBackground(p) {
      ctx.clearRect(0, 0, cssW, cssH);

      // 透明模式不画深色底板，只保留网格与零线
      if (!overlay.transparent) {
        var bg = ctx.createLinearGradient(0, 0, 0, cssH);
        bg.addColorStop(0, 'rgba(8, 15, 30, ' + (0.25 + p.bgAlpha * 0.5) + ')');
        bg.addColorStop(1, 'rgba(4, 8, 18, ' + (0.35 + p.bgAlpha * 0.6) + ')');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cssW, cssH);
      }

      if (p.grid) {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.07)';
        ctx.lineWidth = 1;
        var step = 36;
        ctx.beginPath();
        for (var x = 0; x <= cssW; x += step) {
          ctx.moveTo(x + 0.5, 0);
          ctx.lineTo(x + 0.5, cssH);
        }
        for (var y = 0; y <= cssH; y += step) {
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(cssW, y + 0.5);
        }
        ctx.stroke();
      }

      var centerY = cssH / 2;
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, centerY);
      ctx.lineTo(cssW, centerY);
      ctx.stroke();
    }

    function makeBarGradient(x, barW, height, centerY, p) {
      var g;
      if (p.gradDir === 'vertical') {
        g = ctx.createLinearGradient(x, centerY - height / 2, x, centerY + height / 2);
        g.addColorStop(0, p.colorTop);
        g.addColorStop(1, p.colorBottom);
        return g;
      }
      if (p.gradDir === 'horizontal') {
        g = ctx.createLinearGradient(0, 0, cssW, 0);
        g.addColorStop(0, p.colorTop);
        g.addColorStop(1, p.colorBottom);
        return g;
      }
      g = ctx.createLinearGradient(x - barW, centerY - height / 2, x + barW, centerY + height / 2);
      g.addColorStop(0, p.colorTop);
      g.addColorStop(0.5, mix(p.colorTop, p.colorBottom, 0.5));
      g.addColorStop(1, p.colorBottom);
      return g;
    }

    function roundRect(x, y, w, h, r) {
      var rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }

    /* ---------------- 实时波形绘制 ---------------- */
    function drawLive(nowMs, dt) {
      var p = cfg.live;
      if (values.length !== p.barCount) resetLive();
      var targets = readTargets();
      updateLevel();

      drawBackground(p);

      var n = p.barCount;
      var usableW = Math.max(1, cssW - p.padding * 2);
      var slot = usableW / n;
      var barW = Math.max(1, slot * p.barWidth);
      var centerY = cssH / 2;
      var maxHalf = (cssH * 0.92) / 2;

      // 0 电平基线：整屏贯通，两端可渐隐；画在柱子下方
      if (p.padZero) {
        var lineH = 2;
        var lineY = centerY - lineH / 2;
        if (p.padZeroFade) {
          var solid = hexAlpha(p.colorTop, 1);
          var clear = hexAlpha(p.colorTop, 0);
          var lg = ctx.createLinearGradient(0, 0, cssW, 0);
          lg.addColorStop(0, clear);
          lg.addColorStop(0.18, solid);
          lg.addColorStop(0.82, solid);
          lg.addColorStop(1, clear);
          ctx.fillStyle = lg;
        } else {
          ctx.fillStyle = makeBarGradient(0, cssW, lineH, centerY, p);
        }
        ctx.fillRect(0, lineY, cssW, lineH);
      }

      ctx.save();
      if (p.glow > 0) {
        ctx.shadowColor = p.colorTop;
        ctx.shadowBlur = p.glow;
      }

      var peakAge = p.peakHold;
      // 无信号时完全收进零线，不残留最小高度的小平点
      var SILENT_EPS = 0.005;
      for (var i = 0; i < n; i += 1) {
        var target = targets[i];
        var k = target > values[i] ? p.attack : p.release;
        values[i] += (target - values[i]) * Math.min(1, k * (dt * 60));
        if (values[i] < SILENT_EPS) {
          values[i] = 0;
          peaks[i] = 0;
          continue;
        }

        var h = Math.max(p.minHeight, values[i] * maxHalf);
        var x = p.padding + slot * i + (slot - barW) / 2;
        var y = centerY - h;

        ctx.fillStyle = makeBarGradient(x, barW, h, centerY - h / 2, p);
        roundRect(x, y, barW, h, p.radius);
        ctx.fill();

        if (p.reflection) {
          var rh = Math.max(1, h * p.reflectionRatio);
          var skew = Math.tan((p.reflectionSkew * Math.PI) / 180);
          var rGrad = ctx.createLinearGradient(0, centerY, 0, centerY + rh);
          rGrad.addColorStop(0, hexAlpha(p.colorTop, p.reflectionAlpha));
          rGrad.addColorStop(1, hexAlpha(p.colorBottom, p.reflectionAlpha * (1 - p.reflectionFade)));
          ctx.save();
          ctx.translate(0, centerY);
          ctx.transform(1, 0, skew, 1, 0, 0);
          ctx.translate(0, -centerY);
          ctx.fillStyle = rGrad;
          roundRect(x, centerY, barW, rh, p.radius * 0.8);
          ctx.fill();
          ctx.restore();
        }

        if (p.peaks) {
          if (values[i] >= peaks[i]) {
            peaks[i] = values[i];
            peakTimes[i] = nowMs;
          } else if (nowMs - peakTimes[i] > peakAge * 1000) {
            peaks[i] = Math.max(values[i], peaks[i] - p.peakFall * dt);
          }
          var py = centerY - (peaks[i] * maxHalf) - 3;
          var pyBottom = centerY + (peaks[i] * maxHalf) + 3;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          if (p.mirror && p.reflection) {
            roundRect(x, pyBottom - 2, barW, 2, 1);
            ctx.fill();
          }
          roundRect(x, py, barW, 2, 1);
          ctx.fill();
        }
      }

      ctx.restore();
      return targets;
    }

    /* ---------------- 历史波形绘制 ---------------- */
    function hRoundRect(x, y, w, h, r) {
      var rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }

    function pushBuffer(value) {
      if (!hbuf.length) return;
      hbuf.shift();
      hbuf.push(clamp(value, 0, 1));
    }

    function drawHistory(dt, targets) {
      if (!hbuf.length) return;
      var p = cfg.history;

      // 当前包络：电平与频谱均值取大者
      var mean = 0;
      for (var m = 0; m < targets.length; m += 1) mean += targets[m];
      mean = targets.length ? mean / targets.length : 0;
      var instVal = Math.min(1, Math.max(level, mean) * p.gain * 0.5);
      var idleMode = !analyser;
      var idleHeartbeat = idleMode && p.type === 'ecg' && p.idleBeat;
      // 空闲时没有真实音频：基线固定为 0
      if (idleMode) hval = 0;
      else hval += (instVal - hval) * Math.min(1, (0.12 + p.smooth) * dt * 60);

      // 外部调用 pushHistory 后进入手动驱动模式，不再自动补零
      if (!manualHistory) {
        hacc += p.speed * dt;
        var steps = Math.floor(hacc);
        if (steps > 0) {
          hacc -= steps;
          steps = Math.min(steps, hbuf.length);
          var beatAmp = Math.min(1.1, p.gain / 2.4) * 0.75;
          var speedNow = Math.max(20, p.speed || 180);
          var period = Math.max(1.2, cssW / speedNow);
          var nowSec = nowSeconds();
          for (var s = 0; s < steps; s += 1) {
            if (idleHeartbeat) {
              var ts = nowSec - (steps - 1 - s) / speedNow;
              var livePhase = ((ts / period) % 1 + 1) % 1;
              // 上方单波走到画面 50% 时，心跳刚好从右侧开始
              var ph = (livePhase - 0.5 + 1) % 1;
              pushBuffer(Math.min(1, beatShape(ph) * beatAmp));
            } else {
              pushBuffer(idleMode ? 0 : hval);
            }
          }
        }
      }

      var midY = cssH / 2;
      var amp = cssH * 0.42 * p.zoom;
      var yFor = function (v) { return midY - v * amp; };
      var color = p.color;

      ctx.clearRect(0, 0, cssW, cssH);

      if (!overlay.transparent) {
        var bg = ctx.createLinearGradient(0, 0, 0, cssH);
        bg.addColorStop(0, 'rgba(6, 12, 20, 0.85)');
        bg.addColorStop(1, 'rgba(3, 8, 14, 0.95)');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cssW, cssH);
      }

      if (p.grid) {
        var minor = 8;
        var major = 40;
        ctx.lineWidth = 1;
        ctx.strokeStyle = hexAlpha(color, 0.06);
        ctx.beginPath();
        for (var gx = cssW % minor; gx <= cssW; gx += minor) {
          ctx.moveTo(Math.round(gx) + 0.5, 0);
          ctx.lineTo(Math.round(gx) + 0.5, cssH);
        }
        for (var gy = cssH % minor; gy <= cssH; gy += minor) {
          ctx.moveTo(0, Math.round(gy) + 0.5);
          ctx.lineTo(cssW, Math.round(gy) + 0.5);
        }
        ctx.stroke();

        ctx.strokeStyle = hexAlpha(color, 0.16);
        ctx.beginPath();
        for (var mx = cssW % major; mx <= cssW; mx += major) {
          ctx.moveTo(Math.round(mx) + 0.5, 0);
          ctx.lineTo(Math.round(mx) + 0.5, cssH);
        }
        for (var my = cssH % major; my <= cssH; my += major) {
          ctx.moveTo(0, Math.round(my) + 0.5);
          ctx.lineTo(cssW, Math.round(my) + 0.5);
        }
        ctx.stroke();
      }

      // 中线
      ctx.strokeStyle = hexAlpha(color, 0.2);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY + 0.5);
      ctx.lineTo(cssW, midY + 0.5);
      ctx.stroke();

      var type = p.type;
      // 心电图可分别留出左右空白（百分比），数据区相应压缩
      var clampPad = function (v) { return clamp(Number(v) || 0, 0, 50); };
      var leftPadPct = type === 'ecg' ? clampPad(p.leftPad) : 0;
      var rightPadPct = type === 'ecg' ? clampPad(p.rightPad) : 0;
      var padL = (cssW * leftPadPct) / 100;
      var drawW = Math.max(12, cssW * (1 - (leftPadPct + rightPadPct) / 100));
      var step = drawW / Math.max(1, hbuf.length - 1);

      // 0 电平基线：与波形线同宽、同色、同发光
      if (p.padZero) {
        ctx.save();
        if (p.glow) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 10;
        }
        if (p.padZeroFade) {
          var solid = hexAlpha(color, 1);
          var clear = hexAlpha(color, 0);
          var pg = ctx.createLinearGradient(0, 0, cssW, 0);
          pg.addColorStop(0, clear);
          pg.addColorStop(0.18, solid);
          pg.addColorStop(0.82, solid);
          pg.addColorStop(1, clear);
          ctx.strokeStyle = pg;
        } else {
          ctx.strokeStyle = hexAlpha(color, 1);
        }
        ctx.lineWidth = p.lineWidth;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(cssW, midY);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      if (p.glow) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
      }
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = p.lineWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // 柱状类：像素模式按「柱宽 + 柱间距」排布；占比模式按格子宽度换算
      var sampleAt = function (x) {
        var idx = Math.max(0, Math.min(hbuf.length - 1, Math.round((x - padL) / step)));
        return hbuf[idx];
      };
      var forEachBar = function (fn) {
        var i;
        if (p.barMode === 'ratio') {
          var wRatio = Math.max(1, step * p.barRatio);
          for (i = 0; i < hbuf.length; i += 1) fn(padL + i * step, wRatio, hbuf[i]);
          return;
        }
        var wPx = Math.max(1, p.barWidth);
        var space = wPx + Math.max(0, p.barGap);
        for (var bx = padL + drawW - wPx / 2; bx > padL - wPx; bx -= space) fn(bx, wPx, sampleAt(bx));
      };

      if (type === 'bars') {
        forEachBar(function (x, w, v) {
          var h = Math.max(1, v * amp * 2);
          ctx.globalAlpha = 0.25 + v * 0.75;
          ctx.fillRect(x - w / 2, midY - h / 2, w, h);
        });
        ctx.globalAlpha = 1;
      } else if (type === 'mirror') {
        forEachBar(function (x, w, v) {
          var h = Math.max(1, v * amp);
          ctx.globalAlpha = 0.3 + v * 0.7;
          ctx.fillRect(x - w / 2, midY - h, w, h * 2);
        });
        ctx.globalAlpha = 1;
      } else if (type === 'wave') {
        forEachBar(function (x, w, v) {
          var h = Math.max(1, Math.pow(v, 0.85) * amp * 2);
          var fade = 0.35 + (x / Math.max(1, cssW)) * 0.65;
          ctx.globalAlpha = Math.min(1, fade);
          hRoundRect(x - w / 2, midY - h / 2, w, h, Math.min(w / 2, 1.5));
          ctx.fill();
        });
        ctx.globalAlpha = 1;
      } else if (type === 'dots') {
        for (var di = 0; di < hbuf.length; di += 2) {
          var dr = 0.8 + hbuf[di] * 2.2;
          ctx.globalAlpha = 0.35 + hbuf[di] * 0.65;
          ctx.beginPath();
          ctx.arc(padL + di * step, yFor(hbuf[di]), dr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (type === 'area') {
        var grad = ctx.createLinearGradient(0, midY - amp, 0, midY + amp);
        grad.addColorStop(0, hexAlpha(color, 0.05));
        grad.addColorStop(0.5, hexAlpha(color, 0.45));
        grad.addColorStop(1, hexAlpha(color, 0.05));
        ctx.beginPath();
        ctx.moveTo(padL, midY);
        for (var ai = 0; ai < hbuf.length; ai += 1) ctx.lineTo(padL + ai * step, yFor(hbuf[ai]));
        for (var aj = hbuf.length - 1; aj >= 0; aj -= 1) ctx.lineTo(padL + aj * step, midY + (midY - yFor(hbuf[aj])));
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = hexAlpha(color, 0.9);
        ctx.beginPath();
        for (var ak = 0; ak < hbuf.length; ak += 1) {
          var ax = padL + ak * step;
          if (ak === 0) ctx.moveTo(ax, yFor(hbuf[ak]));
          else ctx.lineTo(ax, yFor(hbuf[ak]));
        }
        ctx.stroke();
      } else {
        // line / ecg：折线；开着零线时跳过 0 值平段，静默处只留零线
        var skipFlat = p.padZero ? 0.002 : -1;
        var pen = false;
        ctx.beginPath();
        for (var li = 0; li < hbuf.length; li += 1) {
          var lv = hbuf[li];
          var lx = padL + li * step;
          if (skipFlat >= 0 && lv <= skipFlat) {
            pen = false;
            continue;
          }
          var ly = yFor(lv);
          if (pen) ctx.lineTo(lx, ly);
          else {
            ctx.moveTo(lx, ly);
            pen = true;
          }
        }
        ctx.stroke();

        if (type === 'ecg' && p.marks) {
          for (var mi = 2; mi < hbuf.length - 2; mi += 1) {
            var mv = hbuf[mi];
            if (mv > 0.45 && mv >= hbuf[mi - 1] && mv >= hbuf[mi + 1] && mv > hbuf[mi - 2] * 1.15) {
              ctx.beginPath();
              ctx.arc(padL + mi * step, yFor(mv), 2.2, 0, Math.PI * 2);
              ctx.fillStyle = '#ffffff';
              ctx.fill();
              ctx.fillStyle = color;
            }
          }
        }
      }

      // 最新值游标：静止在零电平时不画
      ctx.shadowBlur = 0;
      var latest = hbuf[hbuf.length - 1];
      if (latest > 0.02) {
        ctx.beginPath();
        ctx.arc(padL + drawW - 2, yFor(latest), 2.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.9;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    /* ---------------- 配置加载 ---------------- */
    var lastError = null;

    function applyConfigData(data) {
      var clean = sanitizeConfig(data);
      cfg.live = clean.live;
      cfg.history = clean.history;
      if (Object.keys(clean.overlay).length) {
        mergeOverlay(clean.overlay);
        applyOverlay(true);
      }
      manualHistory = false;
      resetLive();
      hacc = 0;
      hval = 0;
    }

    function loadConfig(config) {
      var token = ++loadToken;
      if (!config) {
        readyResolve(inst);
        return Promise.resolve(inst);
      }
      if (typeof config === 'string') {
        return fetch(config, { cache: 'no-store' })
          .then(function (res) {
            if (!res.ok) throw new Error('配置加载失败：HTTP ' + res.status);
            return res.json();
          })
          .then(function (data) {
            if (token !== loadToken || destroyed) return inst;
            applyConfigData(data);
            readyResolve(inst);
            return inst;
          })
          .catch(function (err) {
            lastError = err;
            if (token === loadToken) readyResolve(inst);
            return inst;
          });
      }
      applyConfigData(config);
      readyResolve(inst);
      return Promise.resolve(inst);
    }

    /* ---------------- 主循环 ---------------- */
    function frame(nowMs) {
      if (destroyed) return;
      var dt = (nowMs - lastFrame) / 1000;
      if (!(dt >= 0)) dt = 0;
      dt = Math.min(0.1, dt);
      lastFrame = nowMs;

      if (part === 'live') {
        drawLive(nowMs, dt);
      } else {
        var targets = readTargets();
        updateLevel();
        drawHistory(dt, targets);
      }
      rafId = requestAnimationFrame(frame);
    }

    /* ---------------- 对外 API ---------------- */
    inst = {
      ready: ready,
      setConfig: function (config) {
        return loadConfig(config);
      },
      setAudio: function (source) {
        if (destroyed) return;
        if (!source) {
          teardownAudio();
          mode = 'idle';
          return;
        }
        mode = 'audio';
        setupAudio(source);
      },
      pushHistory: function (value) {
        if (destroyed || part !== 'history') return;
        manualHistory = true;
        pushBuffer(Number(value) || 0);
      },
      /* 悬浮 / 透明 / 拖拽：合并部分字段并立即生效 */
      setOverlay: function (partial) {
        mergeOverlay(partial);
        applyOverlay(true);
        return copyObject(overlay);
      },
      getOverlay: function () {
        return copyObject(overlay);
      },
      setOpacity: function (value) {
        mergeOverlay({ opacity: value });
        applyOverlay(false);
        return overlay.opacity;
      },
      setFloating: function (value) {
        mergeOverlay({ floating: Boolean(value) });
        applyOverlay(true);
        return overlay.floating;
      },
      setTransparent: function (value) {
        mergeOverlay({ transparent: Boolean(value) });
        applyOverlay(false);
        return overlay.transparent;
      },
      setDraggable: function (value) {
        mergeOverlay({ draggable: Boolean(value) });
        applyOverlay(false);
        return overlay.draggable;
      },
      setLocked: function (value) {
        mergeOverlay({ locked: Boolean(value) });
        applyOverlay(false);
        return overlay.locked;
      },
      setPosition: function (x, y) {
        mergeOverlay({ x: x, y: y });
        if (overlay.floating) {
          canvas.style.left = overlay.x + 'px';
          canvas.style.top = overlay.y + 'px';
        }
        return { x: overlay.x, y: overlay.y };
      },
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        loadToken += 1;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        if (ro) {
          ro.disconnect();
          ro = null;
        }
        if (onWindowResize) {
          window.removeEventListener('resize', onWindowResize);
        }
        teardownAudio();
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
        if (overlayHome.detached && !el.created && overlayHome.parent) {
          overlayHome.parent.insertBefore(canvas, overlayHome.next);
        }
        if (el.created && canvas.parentNode) canvas.parentNode.removeChild(canvas);
      },
      // 只读错误信息，便于排查配置加载失败
      lastError: function () { return lastError; }
    };

    // 传入 AudioContext 时，调用方需要拿 analyser 自行接线
    Object.defineProperty(inst, 'analyser', {
      get: function () { return analyser; }
    });

    function onWindowResize() {
      resize(false);
    }

    applyOverlay(false);
    resize(true);
    if (options.autoResize !== false) {
      if (typeof ResizeObserver === 'function') {
        ro = new ResizeObserver(function () { resize(false); });
        ro.observe(canvas);
      } else if (typeof window !== 'undefined') {
        window.addEventListener('resize', onWindowResize);
      }
    }

    if (mode === 'audio' && options.audio) {
      try {
        setupAudio(options.audio);
      } catch (err) {
        lastError = err;
        mode = 'idle';
      }
    }

    rafId = requestAnimationFrame(frame);
    loadConfig(options.config);

    return inst;
  }

  return {
    mount: mount,
    defaults: {
      live: copyObject(LIVE_DEFAULTS),
      history: copyObject(HIST_DEFAULTS)
    }
  };
}));
