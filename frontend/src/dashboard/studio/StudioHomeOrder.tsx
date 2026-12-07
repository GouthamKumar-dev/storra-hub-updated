import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { GripVertical } from "lucide-react";

export interface HomeOrderRow {
  id: string;
  label: string;
  content: ReactNode;
}

interface Props {
  rows: HomeOrderRow[];
  canReorder: boolean;
  onMove: (id: string, index: number) => void;
}

interface SectionDrag {
  id: string;
  pointerId: number;
  startY: number;
  y: number;
  index: number;
  target: number;
  active: boolean;
  frame: number;
  scroller: HTMLElement;
}

function findScrollContainer(element: HTMLElement): HTMLElement {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return document.scrollingElement as HTMLElement;
}

export default function StudioHomeOrder({ rows, canReorder, onMove }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const drag = useRef<SectionDrag | null>(null);
  const [drop, setDrop] = useState<{ id: string; edge: "before" | "after" } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => () => {
    if (drag.current) cancelAnimationFrame(drag.current.frame);
  }, []);

  const move = (id: string, index: number) => {
    const source = rows.findIndex((row) => row.id === id);
    if (!canReorder || source < 0 || source === index || !rows[index]) return;
    onMove(id, index);
    setAnnouncement(`${rows[source].label} moved to position ${index + 1} of ${rows.length}.`);
  };

  const getTargetIndex = (current: SectionDrag) => {
    if (!list.current) return current.index;
    const otherRows = Array.from(list.current.children).filter((_, index) => index !== current.index);
    const next = otherRows.findIndex((row) => {
      const rect = row.getBoundingClientRect();
      return current.y < rect.top + rect.height / 2;
    });
    return next === -1 ? rows.length - 1 : next;
  };

  const updateTarget = (current: SectionDrag) => {
    const target = getTargetIndex(current);
    if (target === current.target) return;
    current.target = target;
    setDrop(target === current.index ? null : {
      id: rows[target].id,
      edge: target < current.index ? "before" : "after",
    });
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>, id: string, index: number) => {
    if (event.button !== 0 || !event.isPrimary || drag.current || !canReorder) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id, index, pointerId: event.pointerId, y: event.clientY, startY: event.clientY, target: index,
      active: false, frame: 0, scroller: findScrollContainer(event.currentTarget),
    };
  };

  const dragMove = (event: PointerEvent<HTMLButtonElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    current.y = event.clientY;
    if (!current.active && Math.abs(current.y - current.startY) >= 4) {
      current.active = true;
      setDragging(current.id);
      const scrollWhileDragging = () => {
        if (drag.current !== current) return;
        const scroller = current.scroller;
        const rect = scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
        const scrollTop = scroller.scrollTop;
        if (current.y < rect.top + 32) scroller.scrollTop -= 10;
        else if (current.y > rect.bottom - 32) scroller.scrollTop += 10;
        if (scrollTop !== scroller.scrollTop) updateTarget(current);
        current.frame = requestAnimationFrame(scrollWhileDragging);
      };
      current.frame = requestAnimationFrame(scrollWhileDragging);
    }
    if (current.active) updateTarget(current);
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>, apply: boolean) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    cancelAnimationFrame(current.frame);
    setDragging(null);
    setDrop(null);
    if (apply && current.active) {
      current.y = event.clientY;
      move(current.id, getTargetIndex(current));
    }
  };

  return (
    <>
      <ol ref={list} className="studio-home-order" aria-label="Home section order">
        {rows.map(({ id, label, content }, index) => (
          <li
            key={id}
            data-home-order-id={id}
            data-dragging={dragging === id || undefined}
            data-drop-edge={drop?.id === id ? drop.edge : undefined}
            className="studio-home-order-row"
          >
            {canReorder && (
              <button
                type="button"
                className="studio-order-handle"
                aria-label={`Reorder ${label}`}
                aria-keyshortcuts="ArrowUp ArrowDown"
                title="Drag to reorder, or use the Up and Down arrow keys"
                onPointerDown={(event) => startDrag(event, id, index)}
                onPointerMove={dragMove}
                onPointerUp={(event) => finishDrag(event, true)}
                onPointerCancel={(event) => finishDrag(event, false)}
                onLostPointerCapture={(event) => finishDrag(event, false)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                  event.preventDefault();
                  const handle = event.currentTarget;
                  move(id, index + (event.key === "ArrowUp" ? -1 : 1));
                  requestAnimationFrame(() => {
                    handle.focus({ preventScroll: true });
                    handle.scrollIntoView({ block: "nearest" });
                  });
                }}
              >
                <GripVertical size={18} aria-hidden="true" />
              </button>
            )}
            {content}
          </li>
        ))}
      </ol>
      <span className="sr-only" role="status">{announcement}</span>
    </>
  );
}
