'use client';

import {
    cloneElement,
    forwardRef,
    isValidElement,
    useCallback,
    useEffect,
    useId,
    useRef,
    type FocusEvent,
    type MouseEvent,
    type ReactElement,
    type ReactNode,
    type Ref,
} from 'react';

import { type FloatingAlign, type FloatingSide } from '../../hooks/useFloatingPosition.js';
import { useFloatingLayer } from '../../hooks/useFloatingLayer.js';
import { useControllableState } from '../../hooks/useControllableState.js';
import { composeRefs } from '../../utils/composeRefs.js';
import { cn } from '../../utils/cn.js';
import {
    overlayLayerZIndex,
    useOverlayContext,
    useOverlayLayer,
} from '../Overlay/OverlayProvider.js';
import { Portal } from '../Portal/Portal.js';

type TooltipTriggerProps = {
    ref?: Ref<HTMLElement>;
    className?: string;
    'data-testid'?: string;
    'aria-describedby'?: string;
    'aria-expanded'?: boolean | 'true' | 'false';
    onMouseEnter?: (event: MouseEvent<HTMLElement>) => void;
    onMouseLeave?: (event: MouseEvent<HTMLElement>) => void;
    onFocus?: (event: FocusEvent<HTMLElement>) => void;
    onBlur?: (event: FocusEvent<HTMLElement>) => void;
    onClick?: (event: MouseEvent<HTMLElement>) => void;
};

export type TooltipProps = {
    content: ReactNode;
    children: ReactNode;
    side?: FloatingSide;
    align?: FloatingAlign;
    sideOffset?: number;
    avoidCollisions?: boolean;
    collisionPadding?: number;
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    delayDuration?: number;
    closeDelay?: number;
    activateOnPress?: boolean;
    className?: string;
    testId?: string;
};

export const Tooltip = forwardRef<HTMLElement, TooltipProps>(function Tooltip(
    {
        content,
        children,
        side = 'top',
        align = 'center',
        sideOffset = 8,
        avoidCollisions = true,
        collisionPadding = 8,
        open,
        defaultOpen = false,
        onOpenChange,
        delayDuration = 300,
        closeDelay = 120,
        activateOnPress = false,
        className,
        testId,
    },
    ref,
) {
    const overlay = useOverlayContext();
    const tooltipId = useId();
    const openTimerRef = useRef<number | null>(null);
    const closeTimerRef = useRef<number | null>(null);
    const pressedOpen = useRef(false);
    const [actualOpen, setOpen] = useControllableState({
        value: open,
        defaultValue: defaultOpen,
        onChange: onOpenChange,
    });
    const { triggerRef, contentRef, mountContentRef, present, state, style } = useFloatingLayer<
        HTMLElement,
        HTMLDivElement
    >({
        open: actualOpen,
        presenceDuration: 140,
        side,
        align,
        sideOffset,
        avoidCollisions,
        collisionPadding,
        collisionBoundary: 'viewport',
        maxContentWidth: 320,
    });
    const { id: layerId, index: layerIndex } = useOverlayLayer(present);
    const clearOpenTimer = useCallback(() => {
        if (openTimerRef.current === null) return;
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
    }, []);
    const clearCloseTimer = useCallback(() => {
        if (closeTimerRef.current === null) return;
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
    }, []);
    const scheduleOpen = useCallback(() => {
        clearCloseTimer();
        if (pressedOpen.current) return;
        clearOpenTimer();
        if (delayDuration <= 0) {
            setOpen(true);
            return;
        }
        openTimerRef.current = window.setTimeout(() => {
            openTimerRef.current = null;
            setOpen(true);
        }, delayDuration);
    }, [clearCloseTimer, clearOpenTimer, delayDuration, setOpen]);
    const scheduleClose = useCallback(() => {
        if (pressedOpen.current) return;
        clearOpenTimer();
        clearCloseTimer();
        if (closeDelay <= 0) {
            setOpen(false);
            return;
        }
        closeTimerRef.current = window.setTimeout(() => {
            closeTimerRef.current = null;
            setOpen(false);
        }, closeDelay);
    }, [clearCloseTimer, clearOpenTimer, closeDelay, setOpen]);

    const dismiss = useCallback(() => {
        pressedOpen.current = false;
        clearOpenTimer();
        clearCloseTimer();
        setOpen(false);
    }, [clearOpenTimer, clearCloseTimer, setOpen]);

    useEffect(
        () => () => {
            clearOpenTimer();
            clearCloseTimer();
        },
        [clearCloseTimer, clearOpenTimer],
    );

    useEffect(() => {
        if (!actualOpen || !activateOnPress) pressedOpen.current = false;
    }, [activateOnPress, actualOpen]);

    const canDismiss = open === undefined || onOpenChange !== undefined;
    useEffect(() => {
        if (!actualOpen || !canDismiss) return;
        const ownerDocument = triggerRef.current?.ownerDocument;
        if (!ownerDocument) return;

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            event.preventDefault();
            dismiss();
        };
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (triggerRef.current?.contains(target) || contentRef.current?.contains(target))
                return;
            dismiss();
        };

        ownerDocument.addEventListener('keydown', onKeyDown);
        if (activateOnPress) ownerDocument.addEventListener('pointerdown', onPointerDown, true);
        return () => {
            ownerDocument.removeEventListener('keydown', onKeyDown);
            if (activateOnPress)
                ownerDocument.removeEventListener('pointerdown', onPointerDown, true);
        };
    }, [activateOnPress, actualOpen, canDismiss, contentRef, dismiss, triggerRef]);

    const triggerHandlers = {
        onMouseEnter: scheduleOpen,
        onMouseLeave: scheduleClose,
        onFocus: (event: FocusEvent<HTMLElement>) => {
            if (isKeyboardFocus(event.currentTarget)) {
                clearOpenTimer();
                clearCloseTimer();
                setOpen(true);
            }
        },
        onBlur: () => {
            if (pressedOpen.current) dismiss();
            else scheduleClose();
        },
        onClick: activateOnPress
            ? (event: MouseEvent<HTMLElement>) => {
                  if (event.defaultPrevented) return;
                  if (pressedOpen.current) {
                      dismiss();
                      return;
                  }
                  clearOpenTimer();
                  clearCloseTimer();
                  pressedOpen.current = true;
                  if (!actualOpen) setOpen(true);
              }
            : undefined,
    };
    const FallbackTrigger = activateOnPress ? 'button' : 'span';
    const trigger = isValidElement(children) ? (
        cloneTooltipTrigger(children as ReactElement<TooltipTriggerProps>, {
            ref: composeRefs(triggerRef, ref),
            testId,
            describedBy: present ? tooltipId : undefined,
            expanded: activateOnPress ? actualOpen : undefined,
            ...triggerHandlers,
        })
    ) : (
        <FallbackTrigger
            ref={composeRefs(triggerRef, ref)}
            type={activateOnPress ? 'button' : undefined}
            className="oui-tooltip-trigger"
            data-testid={testId}
            aria-describedby={present ? tooltipId : undefined}
            aria-expanded={activateOnPress ? actualOpen : undefined}
            {...triggerHandlers}
        >
            {children}
        </FallbackTrigger>
    );

    return (
        <>
            {trigger}
            {present ? (
                <Portal>
                    <div
                        ref={mountContentRef}
                        role="tooltip"
                        id={tooltipId}
                        className={cn('oui-tooltip-content', className)}
                        data-state={state}
                        data-layer="dropdown"
                        data-oui-layer-id={layerId}
                        data-oui-layer-index={layerIndex}
                        data-testid={testId ? `${testId}-content` : undefined}
                        style={{
                            ...style,
                            zIndex: overlayLayerZIndex(overlay.zIndex, 'dropdown', layerIndex),
                        }}
                        onMouseEnter={clearCloseTimer}
                        onMouseLeave={scheduleClose}
                    >
                        {content}
                    </div>
                </Portal>
            ) : null}
        </>
    );
});

function cloneTooltipTrigger(
    trigger: ReactElement<TooltipTriggerProps>,
    {
        ref,
        testId,
        onMouseEnter,
        onMouseLeave,
        onFocus,
        onBlur,
        onClick,
        describedBy,
        expanded,
    }: TooltipTriggerProps & { testId?: string; describedBy?: string; expanded?: boolean },
) {
    return cloneElement(trigger, {
        ref: composeRefs(trigger.props.ref, ref),
        className: cn('oui-tooltip-trigger', trigger.props.className),
        ...(testId === undefined ? {} : { 'data-testid': testId }),
        'aria-describedby':
            [trigger.props['aria-describedby'], describedBy].filter(Boolean).join(' ') || undefined,
        'aria-expanded': expanded ?? trigger.props['aria-expanded'],
        onMouseEnter: (event) => {
            trigger.props.onMouseEnter?.(event);
            onMouseEnter?.(event);
        },
        onMouseLeave: (event) => {
            trigger.props.onMouseLeave?.(event);
            onMouseLeave?.(event);
        },
        onFocus: (event) => {
            trigger.props.onFocus?.(event);
            onFocus?.(event);
        },
        onBlur: (event) => {
            trigger.props.onBlur?.(event);
            onBlur?.(event);
        },
        onClick: onClick
            ? (event) => {
                  trigger.props.onClick?.(event);
                  onClick(event);
              }
            : trigger.props.onClick,
    });
}

function isKeyboardFocus(element: HTMLElement) {
    return element.matches(':focus-visible');
}
