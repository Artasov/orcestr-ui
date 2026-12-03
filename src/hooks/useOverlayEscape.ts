'use client';

import { useEffect, useRef, type RefObject } from 'react';

import {
    getTopOverlayLayer,
    useOverlayManager,
} from '../components/Overlay/OverlayProvider.js';

export function useOverlayEscape(
    ref: RefObject<HTMLElement | null>,
    active: boolean,
    onEscape: (event: KeyboardEvent) => void,
) {
    const manager = useOverlayManager();
    const { escapeLayers } = manager;
    const handler = useRef(onEscape);
    handler.current = onEscape;

    useEffect(() => {
        const node = ref.current;
        const view = node?.ownerDocument.defaultView;
        if (!active || !node || !view) return;

        escapeLayers.add(node);
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            if (getTopOverlayLayer(manager, escapeLayers, node.ownerDocument) !== node) return;

            // Let editors, nested menu lists and document keyboard sensors handle Escape first.
            handler.current(event);
            event.preventDefault();
        };
        view.addEventListener('keydown', onKeyDown);
        return () => {
            escapeLayers.delete(node);
            view.removeEventListener('keydown', onKeyDown);
        };
    }, [active, escapeLayers, manager, ref]);
}
