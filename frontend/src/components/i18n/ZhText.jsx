import { useEffect } from "react";
import { useLocale } from "../../contexts/LocaleContext";
import { isChineseLocale, translateUiText } from "./pageZh";

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "CODE", "TEXTAREA", "INPUT"]);
const ATTRS = ["placeholder", "title", "aria-label", "alt", "label"];

/** Codes / IDs marked with data-zh-skip must stay in the original English. */
function shouldSkip(el) {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  return Boolean(el.closest?.("[data-zh-skip]"));
}

function translateTree(root, locale) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  const nodes = [];
  let current = walker.nextNode();
  while (current) {
    nodes.push(current);
    current = walker.nextNode();
  }
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement;
      if (shouldSkip(parent)) continue;
      const next = translateUiText(locale, node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
      continue;
    }
    if (shouldSkip(node) && node.tagName !== "INPUT") continue;
    for (const attr of ATTRS) {
      if (!node.hasAttribute?.(attr)) continue;
      if (shouldSkip(node)) continue;
      const value = node.getAttribute(attr);
      const next = translateUiText(locale, value);
      if (next !== value) node.setAttribute(attr, next);
    }
  }
}

/**
 * Rewrites on-screen English when the company locale is Chinese.
 * One mount covers every page, including ones added upstream later,
 * as long as the wording is in the phrase list.
 */
export default function ZhText() {
  const { locale } = useLocale();

  useEffect(() => {
    if (!isChineseLocale(locale)) return undefined;
    const root = document.getElementById("root");
    if (!root) return undefined;
    let frame = 0;
    const run = () => {
      frame = 0;
      translateTree(root, locale);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(run);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    });
    schedule();
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [locale]);

  return null;
}
