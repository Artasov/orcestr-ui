'use client';

import { useContext, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { OrcestrThemeContext } from '../../theme/useTheme.js';
import { useOverlayContext } from '../Overlay/OverlayProvider.js';

export function Portal({
    children,
    container,
}: {
    children: ReactNode;
    container?: HTMLElement | null;
}) {
    const mounted = useSyncExternalStore(subscribeMounted, clientMounted, serverMounted);
    const overlay = useOverlayContext();
    const theme = useContext(OrcestrThemeContext);

    if (!mounted) return null;

    const target =
        container !== undefined
            ? (container ?? document.body)
            : (overlay.portalContainer ?? (overlay.portalToBody ? document.body : null));
    if (!target) return null;
    if (!theme || target === overlay.defaultPortalContainer) {
        return createPortal(children, target);
    }
    const scope = target.closest('[data-oui-theme-scope]')?.getAttribute('data-oui-theme-scope');
    if (theme.scopeId && scope === theme.scopeId) return createPortal(children, target);
    return createPortal(
        <div
            className="oui-root"
            data-oui-portal-theme=""
            data-oui-theme={theme.mode}
            data-oui-theme-scope={theme.scopeId}
            style={{ ...theme.cssVariables, display: 'contents' }}
        >
            {children}
        </div>,
        target,
    );
}

function subscribeMounted() {
    return () => {};
}

function clientMounted() {
    return true;
}

function serverMounted() {
    return false;
}
