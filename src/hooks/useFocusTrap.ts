'use client';

import { useEffect, useRef, type RefObject } from 'react';

import {
    getOverlayLayer,
    getOverlayLayerIndex,
    getOverlayPortalContainer,
    getTopOverlayLayer,
    isOverlayDescendant,
    isTopOverlayFocusLayer,
    makeOverlayBackgroundInert,
    registerOverlayFocusLayer,
    useOverlayManager,
    type OverlayManager,
} from '../components/Overlay/OverlayProvider.js';
import { useOverlayEscape } from './useOverlayEscape.js';

const focusableSelector = [
    'a[href]',
    'button:not([disabled])',
    'textarea:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    '[contenteditable="true"]',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

export type OpenAutoFocusEvent = {
    preventDefault: () => void;
};

export function useFocusTrap(
    ref: RefObject<HTMLElement | null>,
    enabled: boolean,
    {
        onEscape,
        onOpenAutoFocus,
        modal = true,
    }: {
        onEscape?: (event: KeyboardEvent) => void;
        onOpenAutoFocus?: (event: OpenAutoFocusEvent) => void;
        modal?: boolean;
    } = {},
) {
    const manager = useOverlayManager();
    const onOpenAutoFocusRef = useRef(onOpenAutoFocus);

    onOpenAutoFocusRef.current = onOpenAutoFocus;
    useOverlayEscape(ref, enabled && onEscape !== undefined, (event) => onEscape?.(event));

    useEffect(() => {
        if (!enabled) return;
        const root = ref.current;
        if (!root) return;
        const ownerDocument = root.ownerDocument;
        const previous = ownerDocument.activeElement as HTMLElement | null;
        const id = Symbol('oui-focus-layer');
        const unregisterLayer = registerOverlayFocusLayer(manager, id, root);
        const restoreBackground = modal
            ? makeOverlayBackgroundInert(manager, root)
            : () => undefined;
        const previousTabIndex = root.getAttribute('tabindex');
        if (isTopOverlayFocusLayer(manager, id)) {
            let prevented = false;
            onOpenAutoFocusRef.current?.({
                preventDefault: () => {
                    prevented = true;
                },
            });
            if (!prevented) focusFirst(root);
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (!isTopOverlayFocusLayer(manager, id) || event.defaultPrevented) return;
            if (event.key !== 'Tab') return;
            const nodes = focusableNodes(root);
            if (nodes.length === 0) {
                event.preventDefault();
                focusRoot(root);
                return;
            }
            const firstNode = nodes[0];
            const lastNode = nodes[nodes.length - 1];
            const activeElement = ownerDocument.activeElement;
            if (
                event.shiftKey &&
                (activeElement === firstNode || !isAllowedFocusTarget(manager, root, activeElement))
            ) {
                event.preventDefault();
                lastNode.focus();
            } else if (
                !event.shiftKey &&
                (activeElement === lastNode || !isAllowedFocusTarget(manager, root, activeElement))
            ) {
                event.preventDefault();
                firstNode.focus();
            }
        };

        const handleFocusIn = (event: FocusEvent) => {
            if (!isTopOverlayFocusLayer(manager, id)) return;
            if (isAllowedFocusTarget(manager, root, event.target)) return;
            focusFirst(root);
        };

        ownerDocument.addEventListener('keydown', handleKeyDown, true);
        ownerDocument.addEventListener('focusin', handleFocusIn, true);
        return () => {
            const wasTop = isTopOverlayFocusLayer(manager, id);
            ownerDocument.removeEventListener('keydown', handleKeyDown, true);
            ownerDocument.removeEventListener('focusin', handleFocusIn, true);
            restoreBackground();
            unregisterLayer();
            if (previousTabIndex === null) root.removeAttribute('tabindex');
            else root.setAttribute('tabindex', previousTabIndex);
            if (!wasTop) return;
            const nextLayer = getTopOverlayLayer(manager, manager.focusLayers.values(), ownerDocument);
            if (previous?.isConnected && (!nextLayer || isAllowedFocusTarget(manager, nextLayer, previous))) {
                previous.focus({ preventScroll: true });
            } else if (nextLayer && !isAllowedFocusTarget(manager, nextLayer, ownerDocument.activeElement)) {
                focusFirst(nextLayer);
            }
        };
    }, [enabled, manager, modal, ref]);
}

function focusableNodes(root: HTMLElement) {
    return Array.from(root.querySelectorAll<HTMLElement>(focusableSelector)).filter(
        (node) =>
            !node.hidden &&
            node.getAttribute('aria-hidden') !== 'true' &&
            node.getAttribute('aria-disabled') !== 'true' &&
            !node.closest('[inert]'),
    );
}

function focusFirst(root: HTMLElement) {
    const first = focusableNodes(root)[0];
    if (first) first.focus({ preventScroll: true });
    else focusRoot(root);
}

function focusRoot(root: HTMLElement) {
    if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
    root.focus({ preventScroll: true });
}

function isAllowedFocusTarget(manager: OverlayManager, root: HTMLElement, target: EventTarget | null) {
    const view = root.ownerDocument.defaultView;
    if (!view || !(target instanceof view.Node)) return false;
    if (!(target instanceof view.HTMLElement)) return false;
    if (target.closest('[inert], [aria-hidden="true"]')) return false;
    if (root.contains(target)) return true;

    const rootLayer = getOverlayLayer(root);
    const targetLayer = getOverlayLayer(target);
    if (!rootLayer || !targetLayer) return false;
    if (getOverlayLayerIndex(manager, targetLayer) <= getOverlayLayerIndex(manager, rootLayer)) return false;
    return getOverlayPortalContainer(rootLayer) === getOverlayPortalContainer(targetLayer)
        || isOverlayDescendant(manager, targetLayer.dataset.ouiLayerId, rootLayer.dataset.ouiLayerId);
}
