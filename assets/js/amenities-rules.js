/* =========================================================
   AMARA ONE — Phone-Only Sticky Stacking Scroll Fallback
   Keeps AMARA ONE's exact existing cards and visual design;
   only provides the scroll-driven scale-recede fallback in
   phone mode (< 810px) when CSS scroll-driven animations
   are unsupported.
   ========================================================= */
(function () {
  "use strict";

  var PHONE_MEDIA = "(max-width: 809.98px)";
  var FRAMER_CARD_SELECTORS = [
    ".framer-3n7x8r-container",
    ".framer-nqa6nk-container",
    ".framer-2jd26x-container",
    ".framer-13ka94t-container",
    ".framer-rfwnbw-container",
    ".framer-189ni7h-container",
  ];

  var ACTIVE_CLEANUP = null;

  function teardown() {
    if (ACTIVE_CLEANUP) {
      ACTIVE_CLEANUP();
      ACTIVE_CLEANUP = null;
    }
  }

  function getCardPairs() {
    var amenities = document.getElementById("Amenities");
    if (amenities) {
      var grid = amenities.querySelector(".framer-945mkj");
      if (!grid) return null;
      var pairs = [];
      for (var i = 0; i < FRAMER_CARD_SELECTORS.length; i++) {
        var trigger = grid.querySelector(FRAMER_CARD_SELECTORS[i]);
        var visual = trigger && trigger.querySelector(".framer-gzfMp");
        if (trigger && visual) pairs.push({ trigger: trigger, visual: visual });
      }
      return pairs.length > 1 ? { scope: amenities, pairs: pairs } : null;
    }

    var staticSection = document.querySelector("main > section.amenities");
    if (staticSection) {
      var cards = Array.prototype.slice.call(
        staticSection.querySelectorAll(".amenity-card")
      );
      if (cards.length > 1) {
        return {
          scope: staticSection,
          pairs: cards.map(function (c) {
            return { trigger: c, visual: c };
          }),
        };
      }
    }

    return null;
  }

  function syncFallback() {
    teardown();

    if (typeof window.matchMedia !== "function") return;
    if (!window.matchMedia(PHONE_MEDIA).matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    var supportsScrollTimeline =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports(
        "(animation-timeline: scroll()) and (animation-timeline: view()) and (animation-range: 0% 100%)"
      );
    if (supportsScrollTimeline) return;

    var found = getCardPairs();
    if (!found) return;

    var pairs = found.pairs;
    var rafId = 0;
    var inView = false;

    var updateRecede = function () {
      rafId = 0;
      var h = window.innerHeight || 750;
      var startY = h * 0.85;
      var endY = h * 0.3;
      var span = Math.max(1, startY - endY);

      for (var i = 0; i < pairs.length - 1; i++) {
        var nextTop = pairs[i + 1].trigger.getBoundingClientRect().top;
        var t = Math.max(0, Math.min(1, (startY - nextTop) / span));
        pairs[i].visual.style.scale = (1 - t * 0.08).toFixed(4);
      }
    };

    var onScroll = function () {
      if (!inView || rafId) return;
      rafId = requestAnimationFrame(updateRecede);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    var viewObserver = null;
    if ("IntersectionObserver" in window) {
      viewObserver = new IntersectionObserver(
        function (entries) {
          inView = Boolean(entries[0] && entries[0].isIntersecting);
          if (inView) updateRecede();
        },
        { rootMargin: "200px 0px 200px 0px" }
      );
      viewObserver.observe(found.scope);
    } else {
      inView = true;
      updateRecede();
    }

    ACTIVE_CLEANUP = function () {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (viewObserver) viewObserver.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      for (var i = 0; i < pairs.length; i++) {
        pairs[i].visual.style.scale = "";
      }
    };
  }

  function boot() {
    if (typeof window.matchMedia !== "function") return;
    var phoneQuery = window.matchMedia(PHONE_MEDIA);

    if (typeof phoneQuery.addEventListener === "function") {
      phoneQuery.addEventListener("change", syncFallback);
    } else if (typeof phoneQuery.addListener === "function") {
      phoneQuery.addListener(syncFallback);
    }

    var mainEl = document.getElementById("main");
    if (mainEl && "MutationObserver" in window) {
      var lastAmenities = document.getElementById("Amenities");
      var observer = new MutationObserver(function () {
        var cur = document.getElementById("Amenities");
        if (cur !== lastAmenities) {
          lastAmenities = cur;
          syncFallback();
        }
      });
      observer.observe(mainEl, { childList: true, subtree: true });
    }

    document.addEventListener("framer:pageview", function () {
      setTimeout(syncFallback, 200);
    });

    syncFallback();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
