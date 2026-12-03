/* ==========================================================================
   Wake Wave · 站点脚本
   1) 文档页：本地搜索、按 h2/h3 分块筛选与高亮
   2) 文档页：目录高亮
   3) 主页：Hero 装饰波形 + SDK 实时预览
   无任何外部依赖，全部在本地完成。
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     一、文档搜索
     ------------------------------------------------------------------------ */

  function initDocSearch() {
    var input = document.getElementById("docSearch");
    if (!input) return;

    var searchBox = input.closest(".search");
    var clearBtn = document.getElementById("docSearchClear");
    var summary = document.getElementById("searchSummary");
    var empty = document.getElementById("searchEmpty");
    var main = document.getElementById("docContent") || document;
    var blocks = Array.prototype.slice.call(
      main.querySelectorAll(".doc-block")
    );
    if (!blocks.length) return;

    // 从 DOM 文本构建索引（每次加载只做一次）
    blocks.forEach(function (block) {
      block.__text = (block.textContent || "")
        .toLowerCase()
        .replace(/\s+/g, " ");
    });

    var tocLinks = Array.prototype.slice.call(
      document.querySelectorAll(".doc-toc a[href^='#']")
    );

    function level(block) {
      return block.getAttribute("data-level") === "3" ? 3 : 2;
    }

    function childBlocks(block) {
      return Array.prototype.slice.call(
        block.querySelectorAll(".doc-block")
      );
    }

    function clearHighlights() {
      var marks = main.querySelectorAll("mark.hl");
      Array.prototype.forEach.call(marks, function (mark) {
        var text = document.createTextNode(mark.textContent);
        mark.parentNode.replaceChild(text, mark);
      });
      blocks.forEach(function (block) {
        if (block.normalize) block.normalize();
      });
    }

    function highlight(block, query) {
      var walker = document.createTreeWalker(
        block,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode: function (node) {
            if (!node.nodeValue || !node.nodeValue.trim()) {
              return NodeFilter.FILTER_REJECT;
            }
            var parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (parent.closest("script, style, mark.hl")) {
              return NodeFilter.FILTER_REJECT;
            }
            var nested = parent.closest(".doc-block");
            if (nested && nested !== block) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          }
        }
      );

      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);

      nodes.forEach(function (node) {
        var text = node.nodeValue;
        var lower = text.toLowerCase();
        var index = lower.indexOf(query);
        if (index === -1) return;

        var frag = document.createDocumentFragment();
        var last = 0;
        while (index !== -1) {
          frag.appendChild(document.createTextNode(text.slice(last, index)));
          var mark = document.createElement("mark");
          mark.className = "hl";
          mark.textContent = text.slice(index, index + query.length);
          frag.appendChild(mark);
          last = index + query.length;
          index = lower.indexOf(query, last);
        }
        frag.appendChild(document.createTextNode(text.slice(last)));
        node.parentNode.replaceChild(frag, node);
      });
    }

    function updateToc() {
      tocLinks.forEach(function (link) {
        var target = document.getElementById(link.getAttribute("href").slice(1));
        if (!target) return;
        var block = target.closest(".doc-block");
        link.classList.toggle(
          "is-hidden",
          !!block && block.classList.contains("is-hidden")
        );
      });
    }

    function showAll() {
      blocks.forEach(function (block) {
        block.classList.remove("is-hidden", "is-flash");
      });
      tocLinks.forEach(function (link) {
        link.classList.remove("is-hidden");
      });
      if (summary) summary.textContent = "";
      if (empty) empty.classList.remove("is-visible");
    }

    function applyQuery(raw) {
      var query = (raw || "").trim().toLowerCase();
      clearHighlights();

      if (!query) {
        showAll();
        return;
      }

      blocks.forEach(function (block) {
        block.__match = block.__text.indexOf(query) !== -1;
      });

      var visibleCount = 0;
      var visibleBlocks = [];

      blocks.forEach(function (block) {
        var visible;
        if (level(block) === 3) {
          var parent = block.parentElement
            ? block.parentElement.closest(".doc-block")
            : null;
          visible =
            block.__match || (parent ? parent.__match : false);
        } else {
          var anyChild = childBlocks(block).some(function (child) {
            return child.__match;
          });
          visible = block.__match || anyChild;
          if (visible) visibleCount += 1;
        }
        block.classList.toggle("is-hidden", !visible);
        if (visible) visibleBlocks.push(block);
      });

      // 只在可见块内高亮，避免命中隐藏内容
      visibleBlocks.forEach(function (block) {
        highlight(block, query);
      });

      if (summary) {
        summary.textContent = visibleCount
          ? "找到 " + visibleCount + " 个匹配章节"
          : "";
      }
      if (empty) empty.classList.toggle("is-visible", visibleCount === 0);
      updateToc();
    }

    function firstVisibleSection() {
      for (var i = 0; i < blocks.length; i += 1) {
        if (
          level(blocks[i]) === 2 &&
          !blocks[i].classList.contains("is-hidden")
        ) {
          return blocks[i];
        }
      }
      return null;
    }

    function jumpToFirst() {
      var target = firstVisibleSection();
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      target.classList.remove("is-flash");
      // 触发重绘后重新加上闪烁
      void target.offsetWidth;
      target.classList.add("is-flash");
    }

    var timer = null;
    input.addEventListener("input", function () {
      var value = input.value;
      if (searchBox) searchBox.classList.toggle("has-value", !!value);
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        applyQuery(value);
      }, 40);
    });

    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        applyQuery(input.value);
        jumpToFirst();
      } else if (event.key === "Escape") {
        event.preventDefault();
        input.value = "";
        if (searchBox) searchBox.classList.remove("has-value");
        applyQuery("");
        input.blur();
      }
    });

    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        input.value = "";
        if (searchBox) searchBox.classList.remove("has-value");
        applyQuery("");
        input.focus();
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      var active = document.activeElement;
      var tag = active && active.tagName ? active.tagName.toLowerCase() : "";
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        (active && active.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      input.focus();
      input.select();
    });

    showAll();
    if (input.value && searchBox) {
      searchBox.classList.add("has-value");
      applyQuery(input.value);
    }
  }

  /* ------------------------------------------------------------------------
     二、文档目录高亮
     ------------------------------------------------------------------------ */

  function initTocSpy() {
    var links = Array.prototype.slice.call(
      document.querySelectorAll(".doc-toc a[href^='#']")
    );
    if (!links.length || !("IntersectionObserver" in window)) return;

    var map = {};
    links.forEach(function (link) {
      var id = link.getAttribute("href").slice(1);
      var el = document.getElementById(id);
      if (el) map[id] = link;
    });

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          links.forEach(function (link) {
            link.classList.remove("is-active");
          });
          var link = map[entry.target.id];
          if (link) link.classList.add("is-active");
        });
      },
      { rootMargin: "-88px 0px -70% 0px", threshold: 0 }
    );

    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) observer.observe(el);
    });
  }

  /* ------------------------------------------------------------------------
     三、主页 Hero 装饰波形
     ------------------------------------------------------------------------ */

  function initHeroWave() {
    var canvas = document.getElementById("heroWave");
    if (!canvas) return;

    function draw() {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      var ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      var w = rect.width;
      var h = rect.height;
      var n = 56;
      var gap = w / n;
      var barW = Math.max(2, gap * 0.52);
      var centerY = h * 0.72;
      var grad = ctx.createLinearGradient(0, centerY - h * 0.5, 0, centerY);
      grad.addColorStop(0, "#7dd3fc");
      grad.addColorStop(1, "#6366f1");

      ctx.shadowColor = "rgba(56, 189, 248, 0.55)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = grad;

      for (var i = 0; i < n; i += 1) {
        var t = i / (n - 1);
        var envelope = Math.sin(Math.PI * t);
        var wobble =
          0.55 +
          0.25 * Math.sin(t * Math.PI * 4.2) +
          0.2 * Math.sin(t * Math.PI * 9.4 + 1.1);
        var value = Math.max(0.04, envelope * wobble);
        var bh = Math.max(3, value * h * 0.56);
        var x = i * gap + (gap - barW) / 2;
        var y = centerY - bh;
        var r = Math.min(barW / 2, 4);
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barW, bh, [r, r, 0, 0]);
        } else {
          ctx.rect(x, y, barW, bh);
        }
        ctx.fill();
      }

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(125, 211, 252, 0.24)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, centerY + 0.5);
      ctx.lineTo(w, centerY + 0.5);
      ctx.stroke();
    }

    draw();
    var resizeTimer = null;
    window.addEventListener("resize", function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(draw, 120);
    });
  }

  /* ------------------------------------------------------------------------
     四、主页 SDK 实时预览
     ------------------------------------------------------------------------ */

  function initPreview() {
    var liveCanvas = document.getElementById("previewLive");
    var historyCanvas = document.getElementById("previewHistory");
    var status = document.getElementById("previewStatus");
    if (!liveCanvas || !historyCanvas) return;

    function setStatus(text, isError) {
      if (!status) return;
      status.textContent = text;
      status.classList.toggle("is-error", !!isError);
    }

    if (!window.WaveSDK || typeof window.WaveSDK.mount !== "function") {
      setStatus("未加载 sdk/wave-sdk.js", true);
      return;
    }

    var live = null;
    var history = null;

    try {
      live = window.WaveSDK.mount(liveCanvas, {
        config: "../sdk/sample-config.json",
        part: "live",
        autoResize: true,
        pixelRatioCap: 2
      });
      history = window.WaveSDK.mount(historyCanvas, {
        config: "../sdk/sample-config.json",
        part: "history",
        autoResize: true,
        pixelRatioCap: 2
      });
    } catch (err) {
      setStatus("预览初始化失败：" + (err && err.message ? err.message : err), true);
      return;
    }

    var readyList = [];
    if (live && live.ready) readyList.push(live.ready);
    if (history && history.ready) readyList.push(history.ready);

    Promise.all(readyList)
      .then(function () {
        setStatus("示例配置 · 合成演示数据");
        startHistoryDemo(history);
      })
      .catch(function (err) {
        setStatus(
          "配置加载失败：" + (err && err.message ? err.message : err),
          true
        );
      });
  }

  function startHistoryDemo(history) {
    if (!history || typeof history.pushHistory !== "function") return;

    function gauss(p, mu, sigma) {
      return Math.exp(-((p - mu) * (p - mu)) / (2 * sigma * sigma));
    }

    function beatShape(p) {
      return (
        0.12 * gauss(p, 0.31, 0.02) -
        0.09 * gauss(p, 0.442, 0.006) +
        1.0 * gauss(p, 0.465, 0.0045) -
        0.24 * gauss(p, 0.488, 0.007) +
        0.2 * gauss(p, 0.62, 0.03)
      );
    }

    var start = performance.now();
    window.setInterval(function () {
      var elapsed = (performance.now() - start) / 1000;
      var phase = (elapsed % 2.6) / 2.6;
      var value = Math.max(
        0,
        Math.min(1, beatShape(phase) * 0.9 + Math.random() * 0.04)
      );
      try {
        history.pushHistory(value);
      } catch (err) {
        /* 演示数据失败不影响页面 */
      }
    }, 40);
  }

  /* ------------------------------------------------------------------------
     启动
     ------------------------------------------------------------------------ */

  function boot() {
    initDocSearch();
    initTocSpy();
    initHeroWave();
    initPreview();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
