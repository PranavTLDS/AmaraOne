// Corrections for the exported Framer pages.
// Framer re-renders these pages from its hosted bundle, so edits to the static
// HTML text get overwritten. This script re-applies the fixes after Framer runs.
// The permanent fix is to make these changes in the Framer project and re-export.
(function () {
  var TITLES = {
    "/amenities": "Amenities — Sandhatri Amara One",
    "/interior": "Model Flat — Sandhatri Amara One",
  };
  var TEXT = [
    ["APPROVED by AIA", "APPROVED by AAI"], // Airports Authority of India NOC
    ["Sandhatri Group .", "Sandhatri Group."],
    ["Linkedin", "LinkedIn"],
  ];
  var textReady = false; // text is only patched after hydration, to avoid a React mismatch

  function fixTitle() {
    var t = TITLES[location.pathname.replace(/\.html$/, "").replace(/(.)\/$/, "$1")];
    if (t && document.title !== t) document.title = t;
  }

  function fixLinks(root) {
    if (!root.querySelectorAll) return;
    root.querySelectorAll('a[href^="tel: "], a[href^="mailto: "]').forEach(function (a) {
      a.setAttribute("href", a.getAttribute("href").replace(/^(tel|mailto):\s+/, "$1:"));
    });
  }

  function fixText(root) {
    if (!textReady) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (var n = w.nextNode(); n; n = w.nextNode()) {
      var v = n.nodeValue, o = v;
      for (var i = 0; i < TEXT.length; i++) if (v.indexOf(TEXT[i][0]) !== -1) v = v.split(TEXT[i][0]).join(TEXT[i][1]);
      if (v !== o) n.nodeValue = v;
    }
  }

  new MutationObserver(function (records) {
    fixTitle();
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      if (r.type === "characterData") { if (r.target.parentNode) fixText(r.target.parentNode); continue; }
      for (var j = 0; j < r.addedNodes.length; j++) {
        var n = r.addedNodes[j];
        if (n.nodeType === 1) { fixLinks(n); fixText(n); } else if (n.nodeType === 3 && n.parentNode) fixText(n.parentNode);
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  fixTitle();
  document.addEventListener("DOMContentLoaded", function () { fixLinks(document); });
  window.addEventListener("load", function () {
    var idle = window.requestIdleCallback || function (cb) { setTimeout(cb, 0); };
    setTimeout(function () {
      idle(function () { textReady = true; fixLinks(document); fixText(document.body); fixTitle(); }, { timeout: 2000 });
    }, 2500);
  });
})();
