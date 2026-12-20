import { useCallback, useMemo, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';

export type OverlayContent =
  | { kind: 'image'; uri: string }
  | { kind: 'word'; text: string; color: string }
  | { kind: 'text'; text: string; color: string; boxed: boolean };

export type Overlay = OverlayContent & { id: string };

export type OverlayTransform = { x: number; y: number; scale: number; rotation: number };

export type Stroke = { id: string; d: string; color: string; width: number };

/**
 * Everything added on top of a story. Where each piece sits is kept in a ref, not in state: dragging runs on the UI
 * thread and must not re-render the screen.
 */
export const useStoryOverlays = () => {
  const [items, setItems] = useState<Overlay[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const transforms = useRef(new Map<string, OverlayTransform>());
  const nextId = useRef(0);
  /** 1 while a piece is being dragged / is over the bin. */
  const dragging = useSharedValue(0);
  const overBin = useSharedValue(0);

  const newId = useCallback(() => `o${++nextId.current}`, []);

  const add = useCallback(
    (content: OverlayContent) => setItems((list) => [...list, { ...content, id: newId() }]),
    [newId]
  );
  const update = useCallback(
    (id: string, content: OverlayContent) =>
      setItems((list) => list.map((o) => (o.id === id ? { ...content, id } : o))),
    []
  );
  const remove = useCallback((id: string) => {
    transforms.current.delete(id);
    setItems((list) => list.filter((o) => o.id !== id));
  }, []);
  const toFront = useCallback(
    (id: string) =>
      setItems((list) => {
        if (list[list.length - 1]?.id === id) return list;
        const item = list.find((o) => o.id === id);
        return item ? [...list.filter((o) => o.id !== id), item] : list;
      }),
    []
  );
  const keepTransform = useCallback((id: string, t: OverlayTransform) => {
    transforms.current.set(id, t);
  }, []);

  const addStroke = useCallback(
    (stroke: Omit<Stroke, 'id'>) => setStrokes((list) => [...list, { ...stroke, id: newId() }]),
    [newId]
  );
  const undoStroke = useCallback(() => setStrokes((list) => list.slice(0, -1)), []);

  const clear = useCallback(() => {
    transforms.current.clear();
    setItems([]);
    setStrokes([]);
  }, []);

  return useMemo(
    () => ({
      items,
      strokes,
      transforms,
      dragging,
      overBin,
      add,
      update,
      remove,
      toFront,
      keepTransform,
      addStroke,
      undoStroke,
      clear,
      hasAny: items.length > 0 || strokes.length > 0,
    }),
    [items, strokes, dragging, overBin, add, update, remove, toFront, keepTransform, addStroke, undoStroke, clear]
  );
};

export type StoryOverlays = ReturnType<typeof useStoryOverlays>;
