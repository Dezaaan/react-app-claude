import { useSyncExternalStore } from "react";

type PanelState = {
  isOpen: boolean;
  /** Exports that finished while the panel was closed: the bell's badge. */
  unseen: readonly string[];
};

/**
 * The exports panel under the bell. Shared so the Export button can open it
 * to show the new export's progress, although the two live in different
 * parts of the page. Opening the panel counts as seeing every export.
 */
let state: PanelState = { isOpen: false, unseen: [] };
const listeners = new Set<() => void>();

const update = (next: PanelState) => {
  state = next;
  listeners.forEach((listener) => listener());
};

const open = () => update({ isOpen: true, unseen: [] });

const close = () => {
  if (state.isOpen) {
    update({ ...state, isOpen: false });
  }
};

export const exportsPanel = {
  open,
  close,
  toggle: () => (state.isOpen ? close() : open()),

  /** A finished export, unless the panel already shows it. */
  markFinished: (id: string) => {
    if (!state.isOpen && !state.unseen.includes(id)) {
      update({ ...state, unseen: [...state.unseen, id] });
    }
  },

  reset: () => update({ isOpen: false, unseen: [] }),
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useExportsPanel = () =>
  useSyncExternalStore(subscribe, () => state);
