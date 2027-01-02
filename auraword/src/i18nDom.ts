/* Reversible DOM localizer for AuraWord UI chrome.
 * Translates UI text nodes and standard UI attributes (title, aria-label, placeholder, data-ph, data-placeholder, alt)
 * while strictly preserving all user document content inside editable surfaces. */
import { tr, type UiLang } from "./i18n";

const UI_ATTRS = ["title", "aria-label", "placeholder", "data-ph", "data-placeholder", "alt"] as const;
const SELF_ATTR_ONLY_SEL = ".editor, .hf-edit, .imm-text";
const SKIP_SUBTREE_SEL = [
  ".editor",
  ".hf-edit",
  ".imm-text",
  "[contenteditable='true']",
  "[contenteditable='']",
  "script",
  "style",
  "noscript",
  ".doc-title",
  ".ver-row b",
  ".cm-text",
  ".cm-quote",
  ".cm-reply",
  "[data-no-i18n]",
].join(",");

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG"]);
const ATTR_ONLY_TAGS = new Set(["TEXTAREA"]);
const CYR_RE = /[А-Яа-яЁё]/;

interface TextEntry {
  orig: string;
  lastApplied: string;
}

interface AttrEntry {
  orig: string;
  lastApplied: string;
}

const textCache = new WeakMap<Text, TextEntry>();
const attrCache = new WeakMap<Element, Partial<Record<(typeof UI_ATTRS)[number], AttrEntry>>>();

let activeLang: UiLang = "ru";
let observer: MutationObserver | null = null;
let applying = false;
let rafId: number | null = null;
const pendingNodes = new Set<Node>();

function isSkippedElement(el: Element): boolean {
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.closest(SKIP_SUBTREE_SEL)) return true;
  return false;
}

function isInsideEditableContent(node: Node): boolean {
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return true;
  if (el.closest(SKIP_SUBTREE_SEL)) return true;
  return false;
}

function applyTextNode(node: Text, lang: UiLang): void {
  const parent = node.parentElement;
  if (!parent || isInsideEditableContent(parent)) return;

  const cur = node.nodeValue ?? "";
  let entry = textCache.get(node);

  if (!entry) {
    // Only track nodes that contain Cyrillic (our source UI language)
    if (!CYR_RE.test(cur)) return;
    entry = { orig: cur, lastApplied: cur };
    textCache.set(node, entry);
  } else if (cur !== entry.lastApplied) {
    // React or app code updated the text node independently
    if (CYR_RE.test(cur)) {
      entry.orig = cur;
      entry.lastApplied = cur;
    } else {
      // Replaced with non-Cyrillic content (user/dynamic data) -> stop tracking
      textCache.delete(node);
      return;
    }
  }

  const next = lang === "ru" ? entry.orig : tr(lang, entry.orig);
  if (cur !== next) {
    node.nodeValue = next;
    entry.lastApplied = next;
  } else {
    entry.lastApplied = cur;
  }
}

function applyElementAttrs(el: Element, lang: UiLang): void {
  const isSelfEditable = el.matches(SELF_ATTR_ONLY_SEL);
  if (!isSelfEditable && SKIP_TAGS.has(el.tagName)) return;
  if (!isSelfEditable && el.parentElement && el.parentElement.closest(SKIP_SUBTREE_SEL)) return;

  let map = attrCache.get(el);
  for (const attr of UI_ATTRS) {
    // Inside editable containers, only allow placeholder/data-ph/data-placeholder on the host itself
    if (isSelfEditable && attr !== "placeholder" && attr !== "data-ph" && attr !== "data-placeholder") continue;

    const val = el.getAttribute(attr);
    if (val === null) continue;

    let entry = map?.[attr];
    if (!entry) {
      if (!CYR_RE.test(val)) continue;
      if (!map) {
        map = {};
        attrCache.set(el, map);
      }
      entry = { orig: val, lastApplied: val };
      map[attr] = entry;
    } else if (val !== entry.lastApplied) {
      if (CYR_RE.test(val)) {
        entry.orig = val;
        entry.lastApplied = val;
      } else {
        delete map![attr];
        continue;
      }
    }

    const next = lang === "ru" ? entry.orig : tr(lang, entry.orig);
    if (val !== next) {
      el.setAttribute(attr, next);
      entry.lastApplied = next;
    } else {
      entry.lastApplied = val;
    }
  }
}

function processSubtree(root: Node, lang: UiLang): void {
  if (root.nodeType === Node.TEXT_NODE) {
    applyTextNode(root as Text, lang);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;

  const startEl = root.nodeType === Node.ELEMENT_NODE ? (root as Element) : document.body;
  if (!startEl) return;

  if (startEl.matches(SELF_ATTR_ONLY_SEL)) {
    applyElementAttrs(startEl, lang);
    return;
  }
  if (isSkippedElement(startEl)) return;

  applyElementAttrs(startEl, lang);

  const walker = document.createTreeWalker(startEl, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element;
        if (el.matches(SELF_ATTR_ONLY_SEL)) {
          applyElementAttrs(el, lang);
          return NodeFilter.FILTER_REJECT;
        }
        if (ATTR_ONLY_TAGS.has(el.tagName)) {
          applyElementAttrs(el, lang);
          return NodeFilter.FILTER_REJECT;
        }
        if (SKIP_TAGS.has(el.tagName) || el.matches(SKIP_SUBTREE_SEL)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let current = walker.nextNode();
  while (current) {
    if (current.nodeType === Node.TEXT_NODE) {
      applyTextNode(current as Text, lang);
    } else if (current.nodeType === Node.ELEMENT_NODE) {
      applyElementAttrs(current as Element, lang);
    }
    current = walker.nextNode();
  }
}

function flushPending(): void {
  rafId = null;
  if (applying || !pendingNodes.size) return;
  const nodes = Array.from(pendingNodes);
  pendingNodes.clear();
  applying = true;
  try {
    for (const n of nodes) {
      if (!n.isConnected) continue;
      processSubtree(n, activeLang);
    }
  } finally {
    applying = false;
  }
}

function scheduleNode(node: Node): void {
  pendingNodes.add(node);
  if (rafId === null) {
    rafId = window.requestAnimationFrame(flushPending);
  }
}

function ensureObserver(): void {
  if (observer || typeof MutationObserver === "undefined" || !document.body) return;
  observer = new MutationObserver((mutations) => {
    if (applying) return;
    for (const m of mutations) {
      if (m.type === "characterData") {
        scheduleNode(m.target);
      } else if (m.type === "attributes") {
        scheduleNode(m.target);
      } else if (m.type === "childList") {
        m.addedNodes.forEach((n) => scheduleNode(n));
      }
    }
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...UI_ATTRS],
  });
}

export function installDomI18n(lang: UiLang): () => void {
  activeLang = lang;
  if (typeof document === "undefined" || !document.body) {
    return () => undefined;
  }
  ensureObserver();
  applying = true;
  try {
    processSubtree(document.body, lang);
  } finally {
    applying = false;
  }
  return () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    pendingNodes.clear();
  };
}
