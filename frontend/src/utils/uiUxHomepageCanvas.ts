import type { UiUxPageId } from "../types/uiUxStudio";

const homepageSettings = [
  "hero", "navbar", "footer", "announcement", "carousel", "discounts", "featured", "pre-footer", "featured-categories", "store-promo", "theme-banner", "theme-block",
] as const;

type HomepageSettingsSection = (typeof homepageSettings)[number];

export interface HomepageCanvasBlock {
  id: string;
  type: string;
  label: string;
  heading?: string;
  items: string[];
}

export function readHomepageCanvasBlocks(value: unknown): HomepageCanvasBlock[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((block) => (
    block && isId(block.id) && isId(block.type) && typeof block.label === "string"
      ? [{
        id: block.id, type: block.type, label: block.label,
        heading: isId(block.heading) ? block.heading : undefined,
        items: Array.isArray(block.items) ? block.items.filter(isId) : [],
      }]
      : []
  ));
}

export type HomepageCanvasSelection =
  | { section: HomepageSettingsSection; itemId?: string }
  | { section: "page-promo" }
  | { section: "page-section"; sectionId: string }
  | { section: "page-element"; sectionId: string; columnId: string; elementId: string };

export const canvasSectionLabels = {
  hero: "Hero banner",
  navbar: "Header",
  footer: "Footer",
  announcement: "Announcement bar",
  carousel: "Banner carousel",
  discounts: "Discount panels",
  featured: "Featured collections",
  "pre-footer": "Pre-footer banners",
  "featured-categories": "Featured categories",
  "store-promo": "Storewide promo bar",
  "theme-banner": "Spotlight banner",
  "theme-block": "Home component",
  "page-promo": "Promo strip",
  "page-section": "Custom section",
  "page-element": "Section element",
} satisfies Record<HomepageCanvasSelection["section"], string>;

export const homepageBlockEditors: Partial<Record<string, HomepageSettingsSection>> = {
  hero: "hero",
  "promo-banners": "carousel",
  discounts: "discounts",
  featured: "featured",
  "custom-banner": "theme-banner",
  footer: "footer",
};

const canvasTargetSelector = [
  "[data-uiux-edit-section]",
  "[data-uiux-home-order-block]",
  ...Object.keys(homepageBlockEditors).map((type) => `[data-studio-type="${type}"]`),
].join(", ");

const previewElementSelector = "a, button, h1, h2, h3, h4, h5, h6, img, input, label, p, select, textarea";

export function resolveUiUxPageId(pathname: string): UiUxPageId {
  if (pathname === "/" || pathname === "") return "home";
  if (pathname === "/products" || pathname.startsWith("/categories") || pathname === "/discounts") return "catalog";
  if (pathname.startsWith("/products/")) return "pdp";
  if (pathname.startsWith("/checkout")) return "checkout";
  if (["/myorders", "/my-orders", "/profile", "/WishlistPage", "/wishlist"].some((path) => pathname.startsWith(path))) return "orders";
  return "about";
}

const isId = (value: unknown): value is string => typeof value === "string" && value.length > 0;

export function readHomepageCanvasSelection(value: unknown): HomepageCanvasSelection | null {
  if (!value || typeof value !== "object" || !("section" in value)) return null;
  const { section } = value;
  if (section === "page-promo") return { section };
  if (section === "page-section" && "sectionId" in value && isId(value.sectionId)) {
    return { section, sectionId: value.sectionId };
  }
  if (section === "page-element") {
    if (
      "sectionId" in value && isId(value.sectionId) &&
      "columnId" in value && isId(value.columnId) &&
      "elementId" in value && isId(value.elementId)
    ) {
      return { section, sectionId: value.sectionId, columnId: value.columnId, elementId: value.elementId };
    }
    return null;
  }
  const settingsSection = homepageSettings.find((candidate) => candidate === section);
  if (!settingsSection) return null;
  const itemId = "itemId" in value && isId(value.itemId) ? value.itemId : undefined;
  return { section: settingsSection, itemId };
}

function selectionFromElement(target: HTMLElement): HomepageCanvasSelection | null {
  const { uiuxEditSection, uiuxEditItem, studioType, studioSectionId, uiuxSectionId, uiuxColumnId, uiuxElementId } = target.dataset;
  const homeBlockId = target.closest<HTMLElement>("[data-uiux-home-order-block]")?.dataset.studioSectionId;
  return readHomepageCanvasSelection({
    section: uiuxEditSection ?? homepageBlockEditors[studioType ?? ""] ?? (homeBlockId ? "theme-block" : undefined),
    itemId: uiuxEditItem ?? studioSectionId ?? homeBlockId,
    sectionId: uiuxSectionId,
    columnId: uiuxColumnId,
    elementId: uiuxElementId,
  });
}

function describeHomeBlock(target: HTMLElement) {
  const { studioSectionId: id, studioType: type, uiuxHomeOrderBlock: label } = target.dataset;
  const heading = target.querySelector("h1, h2")?.textContent?.trim();
  const items = Array.from(target.querySelectorAll("h3, h4, img[alt], [data-uiux-content-item]"), (item) => (
    item.getAttribute("data-uiux-content-item") ?? item.getAttribute("alt") ?? item.textContent ?? ""
  )).map((text) => text.trim()).filter((text) => text && text !== heading);
  return { id, type, label, heading, items: [...new Set(items)] };
}

export function bindUiUxCanvasSelection(pageId: UiUxPageId): () => void {
  const root = document.documentElement;
  const label = document.createElement("div");
  label.className = "uiux-canvas-label";
  label.setAttribute("aria-hidden", "true");
  label.hidden = true;
  document.body.append(label);
  let inspecting = false;
  let matchesEditorPage = false;
  let hovered: Element | null = null;
  let selected: HTMLElement | null = null;
  let reportedSections = "";
  let reportFrame: number | null = null;

  const getSectionTargets = () => Array.from(document.querySelectorAll<HTMLElement>(canvasTargetSelector))
    .filter((element) => element.dataset.uiuxEditSection || element.querySelector(":scope > div > *"));

  const reportSections = () => {
    const targets = getSectionTargets().flatMap((element) => {
      const selection = selectionFromElement(element);
      return selection && selection.section !== "page-element" && selection.section !== "page-promo" && selection.section !== "page-section"
        ? [selection]
        : [];
    });
    const sections = [...new Set(targets.map(({ section }) => section))];
    const blocks = readHomepageCanvasBlocks(Array.from(
      document.querySelectorAll<HTMLElement>("[data-uiux-home-order-block][data-studio-section-id]")
    ).filter((target) => target.querySelector(":scope > div > *")).map(describeHomeBlock));
    const signature = JSON.stringify({ sections, blocks });
    if (signature === reportedSections) return;
    reportedSections = signature;
    window.parent.postMessage({ type: "STORRA_UIUX_HOMEPAGE_SECTIONS", sections, blocks }, window.location.origin);
  };

  const highlight = (target: HTMLElement | null) => {
    selected?.removeAttribute("data-uiux-canvas-selected");
    selected = target;
    selected?.setAttribute("data-uiux-canvas-selected", "");
  };

  const clearHover = () => {
    hovered?.removeAttribute("data-uiux-canvas-hovered");
    hovered = null;
    label.hidden = true;
  };

  const setInspecting = (enabled: boolean) => {
    if (inspecting && !enabled) highlight(null);
    inspecting = enabled;
    root.toggleAttribute("data-uiux-inspecting", enabled);
    if (!enabled) clearHover();
  };

  const inspectAt = (event: MouseEvent) => {
    if (!(event.target instanceof Element) || event.target === root || event.target === document.body) {
      clearHover();
      return null;
    }

    const editable = matchesEditorPage ? event.target.closest<HTMLElement>(canvasTargetSelector) : null;
    const selection = editable && selectionFromElement(editable);
    const target = selection?.section === "page-element" && editable
      ? editable
      : event.target.closest(previewElementSelector) ?? event.target;
    if (target !== hovered) {
      clearHover();
      hovered = target;
      target.setAttribute("data-uiux-canvas-hovered", "");
      if (selection && editable) {
        const name = editable.dataset.uiuxEditLabel || editable.dataset.uiuxHomeOrderBlock || canvasSectionLabels[selection.section];
        label.textContent = target === editable ? name : `${target.localName} · ${name}`;
      } else {
        label.textContent = `${target.localName} · No editor settings`;
      }
      label.hidden = false;
    }
    label.style.setProperty("--uiux-pointer-x", `${event.clientX}px`);
    label.style.setProperty("--uiux-pointer-y", `${event.clientY}px`);
    return editable && selection ? { editable, selection } : null;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (inspecting && event.pointerType !== "touch") inspectAt(event);
  };

  const onClick = (event: MouseEvent) => {
    if (!inspecting) return;
    event.preventDefault();
    event.stopPropagation();
    const picked = inspectAt(event);
    if (!picked || event.type !== "click") return;

    highlight(picked.editable);
    window.parent.postMessage({ type: "STORRA_UIUX_CANVAS_SELECT", pageId, selection: picked.selection }, window.location.origin);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!inspecting || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    setInspecting(false);
    window.parent.postMessage({ type: "STORRA_UIUX_INSPECT_EXIT" }, window.location.origin);
  };

  const onMessage = (event: MessageEvent) => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    if (event.data?.type === "STORRA_UIUX_INSPECT_MODE") {
      matchesEditorPage = event.data.pageId === pageId;
      setInspecting(event.data.enabled === true);
      return;
    }
    if (event.data?.type !== "STORRA_UIUX_FOCUS_SECTION" || !matchesEditorPage) return;

    const selection = readHomepageCanvasSelection(event.data.selection);
    const target = selection && getSectionTargets().find((element) => {
      const candidate = selectionFromElement(element);
      if (candidate?.section !== selection.section) return false;
      if (selection.section === "page-element") {
        return candidate.section === "page-element" && candidate.sectionId === selection.sectionId &&
          candidate.columnId === selection.columnId && candidate.elementId === selection.elementId;
      }
      if (selection.section === "page-section") {
        return candidate.section === "page-section" && candidate.sectionId === selection.sectionId;
      }
      return !("itemId" in selection && selection.itemId) ||
        ("itemId" in candidate && candidate.itemId === selection.itemId);
    });
    highlight(target || null);
    const scroller = target?.closest<HTMLElement>("[data-uiux-preview-scroll]");
    if (target && scroller) {
      const { top, height } = target.getBoundingClientRect();
      const viewport = scroller.getBoundingClientRect();
      scroller.scrollBy({ top: top - viewport.top - (viewport.height - height) / 2, behavior: "smooth" });
    }
  };

  document.addEventListener("click", onClick, true);
  document.addEventListener("auxclick", onClick, true);
  document.addEventListener("contextmenu", onClick, true);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("pointermove", onPointerMove, true);
  root.addEventListener("pointerleave", clearHover);
  document.addEventListener("scroll", clearHover, true);
  window.addEventListener("message", onMessage);
  window.parent.postMessage({ type: "STORRA_UIUX_CANVAS_READY" }, window.location.origin);

  const observer = pageId === "home" ? new MutationObserver(() => {
    if (reportFrame !== null) return;
    reportFrame = window.requestAnimationFrame(() => {
      reportFrame = null;
      reportSections();
    });
  }) : null;
  if (observer) {
    observer.observe(document.body, { childList: true, subtree: true });
    reportSections();
  }

  return () => {
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("auxclick", onClick, true);
    document.removeEventListener("contextmenu", onClick, true);
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("pointermove", onPointerMove, true);
    root.removeEventListener("pointerleave", clearHover);
    document.removeEventListener("scroll", clearHover, true);
    window.removeEventListener("message", onMessage);
    observer?.disconnect();
    if (reportFrame !== null) window.cancelAnimationFrame(reportFrame);
    highlight(null);
    setInspecting(false);
    label.remove();
  };
}
