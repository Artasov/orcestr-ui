'use client';

import { useCallback, useSyncExternalStore, type RefObject } from 'react';

import { getTopOverlayLayer, useOverlayManager, type OverlayManager } from '../components/Overlay/OverlayProvider.js';

type ModalStore = {
    layers: Map<HTMLElement, OverlayManager>;
    listeners: Set<() => void>;
};

const documentModals = new WeakMap<Document, ModalStore>();

function getModalStore(ownerDocument: Document) {
    let store = documentModals.get(ownerDocument);
    if (!store) {
        store = { layers: new Map(), listeners: new Set() };
        documentModals.set(ownerDocument, store);
    }
    return store;
}

export function useOverlayModalRef<T extends HTMLElement>(ref: RefObject<T | null>, active: boolean) {
    const manager = useOverlayManager();
    return useCallback((modal: T | null) => {
        ref.current = modal;
        if (!active || !modal) return;
        const { layers, listeners } = getModalStore(modal.ownerDocument);
        const notify = () => {
            for (const listener of listeners) listener();
        };
        layers.set(modal, manager);
        manager.layerListeners.add(notify);
        notify();
        return () => {
            ref.current = null;
            layers.delete(modal);
            manager.layerListeners.delete(notify);
            notify();
        };
    }, [active, manager, ref]);
}

export function useActiveOverlayModal(ownerDocument: Document | null) {
    const subscribe = useCallback((listener: () => void) => {
        if (!ownerDocument) return () => undefined;
        const { listeners } = getModalStore(ownerDocument);
        listeners.add(listener);
        return () => { listeners.delete(listener); };
    }, [ownerDocument]);

    const getSnapshot = useCallback(() => {
        if (!ownerDocument) return null;
        const store = documentModals.get(ownerDocument);
        if (!store?.layers.size) return null;
        const manager = Array.from(store.layers.values()).at(-1)!;
        const layers = Array.from(store.layers).filter(([, owner]) => owner === manager).map(([layer]) => layer);
        return getTopOverlayLayer(manager, layers, ownerDocument);
    }, [ownerDocument]);

    return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
