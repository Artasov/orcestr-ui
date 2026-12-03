'use client';

import {
    useContext,
    useEffect,
    useId,
    useMemo,
    useRef,
    type CSSProperties,
    type ReactNode,
} from 'react';
import { LuX } from 'react-icons/lu';

import { useDisclosure } from '../../hooks/useDisclosure.js';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { useOverlayEscape } from '../../hooks/useOverlayEscape.js';
import { useOverlayModalRef } from '../../hooks/useOverlayModal.js';
import { usePresence } from '../../hooks/usePresence.js';
import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import { OrcestrThemeContext } from '../../theme/useTheme.js';
import { cn } from '../../utils/cn.js';
import { IconButton } from '../IconButton/IconButton.js';
import {
    OverlayLayerParent,
    overlayLayerZIndex,
    useOverlayContext,
    useOverlayLayer,
} from '../Overlay/OverlayProvider.js';
import { Portal } from '../Portal/Portal.js';

export type DrawerSide = 'bottom' | 'left' | 'right' | 'top';

export type DrawerProps = {
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    side?: DrawerSide;
    size?: number | string;
    title?: ReactNode;
    description?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
    modal?: boolean;
    trapFocus?: boolean;
    lockScroll?: boolean;
    closeOnBackdropClick?: boolean;
    closeOnEscape?: boolean;
    showBackdrop?: boolean;
    showCloseButton?: boolean;
    className?: string;
    panelClassName?: string;
    bodyClassName?: string;
    backdropClassName?: string;
    portalContainer?: HTMLElement | null;
    style?: CSSProperties;
    panelStyle?: CSSProperties;
    backdropStyle?: CSSProperties;
    testId?: string;
};

export function Drawer({
    open,
    defaultOpen,
    onOpenChange,
    side = 'right',
    size,
    title,
    description,
    children,
    footer,
    modal = true,
    trapFocus = modal,
    lockScroll = modal,
    closeOnBackdropClick = true,
    closeOnEscape = true,
    showBackdrop = modal,
    showCloseButton = true,
    className,
    panelClassName,
    bodyClassName,
    backdropClassName,
    portalContainer,
    style,
    panelStyle,
    backdropStyle,
    testId,
}: DrawerProps) {
    const { copy } = useOrcestrUiLocale();
    const themeContext = useContext(OrcestrThemeContext);
    const overlay = useOverlayContext();
    const disclosure = useDisclosure({ open, defaultOpen, onOpenChange });
    const { open: isOpen, setOpen } = disclosure;
    const duration = themeContext?.theme.motion.modalDuration ?? '260ms';
    const durationMs = durationToMs(duration, 260);
    const ease = themeContext?.theme.motion.ease ?? 'cubic-bezier(0.22, 1, 0.36, 1)';
    const { present, state } = usePresence(isOpen, durationMs);
    const { id: layerId, index: layerIndex } = useOverlayLayer(present);
    const zIndex = overlayLayerZIndex(overlay.zIndex, 'modal', layerIndex);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const titleId = useId();
    const descriptionId = useId();
    const resolvedSize = cssSize(size ?? defaultDrawerSize(side));
    const drawerStyle = useMemo(
        () =>
            ({
                '--oui-drawer-size': resolvedSize,
                '--oui-drawer-duration': cssDuration(duration),
                '--oui-drawer-ease': ease,
                zIndex,
                ...style,
            }) as CSSProperties,
        [duration, ease, resolvedSize, style, zIndex],
    );

    const active = isOpen && present && (portalContainer !== undefined || overlay.portalReady);
    const mountPanel = useOverlayModalRef(panelRef, active && modal);
    useFocusTrap(panelRef, active && trapFocus, { modal });
    useOverlayEscape(panelRef, active && (modal || closeOnEscape), () => {
        if (closeOnEscape) setOpen(false);
    });

    useEffect(() => {
        if (!present || !lockScroll) return;
        return overlay.lockScroll(panelRef.current?.ownerDocument);
    }, [lockScroll, overlay, present]);

    if (!present) return null;

    return (
        <Portal container={portalContainer}>
            <div
                className={cn('oui-drawer-layer', className)}
                data-state={state}
                data-side={side}
                data-modal={modal ? 'true' : undefined}
                data-oui-layer-id={layerId}
                data-oui-layer-index={layerIndex}
                data-testid={testId}
                style={drawerStyle}
                inert={!isOpen}
                aria-hidden={!isOpen || undefined}
            >
                {showBackdrop ? (
                    <button
                        type="button"
                        aria-label={copy.common.close}
                        className={cn('oui-drawer-backdrop', backdropClassName)}
                        data-state={state}
                        data-testid={testId ? `${testId}-backdrop` : undefined}
                        style={backdropStyle}
                        onPointerDown={(event) => {
                            if (!closeOnBackdropClick) return;
                            event.preventDefault();
                            setOpen(false);
                        }}
                        onClick={() => {
                            if (closeOnBackdropClick) setOpen(false);
                        }}
                    />
                ) : null}
                <div
                    ref={mountPanel}
                    role={modal ? 'dialog' : 'complementary'}
                    aria-modal={modal ? 'true' : undefined}
                    aria-labelledby={title ? titleId : undefined}
                    aria-describedby={description ? descriptionId : undefined}
                    className={cn('oui-drawer-panel', panelClassName)}
                    data-state={state}
                    data-side={side}
                    data-testid={testId ? `${testId}-panel` : undefined}
                    style={panelStyle}
                >
                    {title || description || showCloseButton ? (
                        <div className="oui-drawer-header">
                            <div className="oui-drawer-title-wrap">
                                {title ? (
                                    <h2 id={titleId} className="oui-drawer-title">
                                        {title}
                                    </h2>
                                ) : null}
                                {description ? (
                                    <p id={descriptionId} className="oui-drawer-description">
                                        {description}
                                    </p>
                                ) : null}
                            </div>
                            {showCloseButton ? (
                                <IconButton
                                    v="ghost"
                                    icon={<LuX size={18} />}
                                    aria-label={copy.common.close}
                                    onClick={() => setOpen(false)}
                                />
                            ) : null}
                        </div>
                    ) : null}
                    <OverlayLayerParent.Provider value={layerId}>
                        <div className={cn('oui-drawer-body', bodyClassName)}>{children}</div>
                        {footer ? <div className="oui-drawer-footer">{footer}</div> : null}
                    </OverlayLayerParent.Provider>
                </div>
            </div>
        </Portal>
    );
}

function defaultDrawerSize(side: DrawerSide) {
    return side === 'left' || side === 'right' ? 'min(86vw, 360px)' : 'min(80vh, 420px)';
}

function cssSize(value: number | string) {
    return typeof value === 'number' ? `${value}px` : value;
}

function cssDuration(value: number | string) {
    return typeof value === 'number' ? `${value}ms` : value;
}

function durationToMs(value: number | string, fallback: number) {
    if (typeof value === 'number') return Math.max(0, value);
    const normalized = value.trim().toLowerCase();
    const parsed = Number.parseFloat(normalized);
    if (!Number.isFinite(parsed)) return fallback;
    if (normalized.endsWith('ms')) return Math.max(0, parsed);
    if (normalized.endsWith('s')) return Math.max(0, parsed * 1000);
    return Math.max(0, parsed);
}
