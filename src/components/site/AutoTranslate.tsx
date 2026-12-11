import { useEffect } from "react";
import { useI18n } from "@/lib/i18n";
import { AM_DICT } from "@/lib/am-dictionary";

const ATTRS = ["placeholder", "title", "aria-label", "alt"] as const;
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE"]);
const origText = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, Record<string, string>>();

function lookup(raw: string): string | null {
  const key = raw.replace(/\s+/g, " ").trim();
  if (!key) return null;
  const hit = AM_DICT[key];
  if (!hit) return null;
  const lead = raw.match(/^\s*/)?.[0] ?? "";
  const trail = raw.match(/\s*$/)?.[0] ?? "";
  return lead + hit + trail;
}

function translateText(node: Text) {
  const p = node.parentElement;
  if (!p || SKIP.has(p.tagName) || p.closest("[data-no-translate],[contenteditable='true']")) return;
  const v = node.nodeValue ?? "";
  const tr = lookup(v);
  if (tr && tr !== v) {
    origText.set(node, v);
    node.nodeValue = tr;
  }
}

function translateEl(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const tr = lookup(v);
    if (tr && tr !== v) {
      const o = origAttr.get(el) ?? {};
      o[a] = v;
      origAttr.set(el, o);
      el.setAttribute(a, tr);
    }
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root as Text);
  if (!(root instanceof Element)) return;
  translateEl(root);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null;
  while ((n = tw.nextNode())) {
    if (n.nodeType === Node.TEXT_NODE) translateText(n as Text);
    else translateEl(n as Element);
  }
}

function restore(root: Element) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n: Node | null;
  while ((n = tw.nextNode())) {
    if (n.nodeType === Node.TEXT_NODE) {
      const o = origText.get(n as Text);
      if (o !== undefined && AM_DICT[o.replace(/\s+/g, " ").trim()] === (n.nodeValue ?? "").trim()) n.nodeValue = o;
    } else {
      const o = origAttr.get(n as Element);
      if (o) for (const [a, v] of Object.entries(o)) (n as Element).setAttribute(a, v);
    }
  }
}

/** When Amharic is chosen, swaps known English text (including dialogs) for its Amharic translation. */
export function AutoTranslate() {
  const { lang } = useI18n();
  useEffect(() => {
    if (lang !== "am") {
      restore(document.body);
      return;
    }
    walk(document.body);
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "characterData") translateText(m.target as Text);
        else if (m.type === "attributes") translateEl(m.target as Element);
        else m.addedNodes.forEach(walk);
      }
    });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
    return () => mo.disconnect();
  }, [lang]);
  return null;
}
