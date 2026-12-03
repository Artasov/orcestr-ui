'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type ReactNode,
    type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { LuCircleAlert, LuCircleCheck, LuCircleX, LuInfo, LuX } from 'react-icons/lu';

import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import { useActiveOverlayModal } from '../../hooks/useOverlayModal.js';
import { Button } from '../Button/Button.js';
import { IconButton } from '../IconButton/IconButton.js';
import { useOverlayContext } from '../Overlay/OverlayProvider.js';
import { Portal } from '../Portal/Portal.js';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';
export type ToastPosition =
    'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';

export type ToastAction = {
    label: string;
    onClick: () => void;
    closeOnClick?: boolean;
};

export type ToastOptions = {
    title: ReactNode;
    message?: ReactNode;
    tone?: ToastTone;
    icon?: ReactNode | false;
    position?: ToastPosition;
    progressColor?: string;
    action?: ToastAction;
    duration?: number | null;
    dedupeKey?: string;
    dismissible?: boolean;
    closeButton?: boolean;
};

export type ToastInput = string | ToastOptions;

type ToastItem = ToastOptions & {
    id: number;
    tone: ToastTone;
    position: ToastPosition;
    createdAt: number;
    state: 'open' | 'closing';
};

type ToastTimer = {
    startedAt: number;
    remaining: number;
};

type ToastContextValue = {
    push: (input: ToastInput, tone?: ToastTone) => number;
    success: (input: ToastInput) => number;
    error: (input: ToastInput) => number;
    warning: (input: ToastInput) => number;
    info: (input: ToastInput) => number;
    dismiss: (id: number) => void;
    clear: () => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);
const DEFAULT_TOAST_DURATION = 4200;
const MAX_VISIBLE_TOASTS = 4;
const TOAST_EXIT_FALLBACK_MS = 5000;
const DEFAULT_TOAST_POSITION: ToastPosition = 'bottom-right';
const announcementStyle: CSSProperties = {
    position: 'absolute',
    width: 1,
    height: 1,
    margin: -1,
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
};
const toastPositions: ToastPosition[] = [
    'top-left',
    'top-center',
    'top-right',
    'bottom-left',
    'bottom-center',
    'bottom-right',
];

function normalizeToast(
    input: ToastInput,
    tone?: ToastTone,
    defaultPosition: ToastPosition = DEFAULT_TOAST_POSITION,
): Omit<ToastItem, 'id' | 'createdAt' | 'state'> {
    if (typeof input === 'string') {
        return {
            title: input,
            tone: tone ?? 'info',
            position: defaultPosition,
        };
    }
    return {
        ...input,
        tone: tone ?? input.tone ?? 'info',
        position: input.position ?? defaultPosition,
    };
}

export function ToastProvider({
    children,
    defaultPosition = DEFAULT_TOAST_POSITION,
    maxVisible = MAX_VISIBLE_TOASTS,
    testId,
}: {
    children: ReactNode;
    defaultPosition?: ToastPosition;
    maxVisible?: number;
    testId?: string;
}) {
    const overlay = useOverlayContext();
    const ownerDocument = overlay.portalContainer?.ownerDocument ?? (typeof document === 'undefined' ? null : document);
    const modal = useActiveOverlayModal(ownerDocument);
    const [items, setItems] = useState<ToastItem[]>([]);
    const itemsRef = useRef<ToastItem[]>([]);
    const nextId = useRef(1);
    const timeoutIds = useRef(new Map<number, number>());
    const removalIds = useRef(new Map<number, number>());
    const timers = useRef(new Map<number, ToastTimer>());

    const setToastItems = useCallback((update: (current: ToastItem[]) => ToastItem[]) => {
        const next = update(itemsRef.current);
        itemsRef.current = next;
        setItems(next);
    }, []);

    const clearTimer = useCallback((id: number) => {
        const timeoutId = timeoutIds.current.get(id);
        if (timeoutId !== undefined) {
            window.clearTimeout(timeoutId);
            timeoutIds.current.delete(id);
        }
        timers.current.delete(id);
    }, []);

    const stopTimer = useCallback((id: number) => {
        const timeoutId = timeoutIds.current.get(id);
        if (timeoutId !== undefined) {
            window.clearTimeout(timeoutId);
            timeoutIds.current.delete(id);
        }
    }, []);

    const clearRemovalTimer = useCallback((id: number) => {
        const timeoutId = removalIds.current.get(id);
        if (timeoutId !== undefined) {
            window.clearTimeout(timeoutId);
            removalIds.current.delete(id);
        }
    }, []);

    const removeToast = useCallback(
        (id: number) => {
            clearTimer(id);
            clearRemovalTimer(id);
            setToastItems((current) => current.filter((item) => item.id !== id));
        },
        [clearRemovalTimer, clearTimer, setToastItems],
    );

    const dismiss = useCallback(
        (id: number) => {
            clearTimer(id);
            setToastItems((current) =>
                current.map((item) => (item.id === id ? { ...item, state: 'closing' } : item)),
            );
            clearRemovalTimer(id);
            const removalId = window.setTimeout(() => {
                removeToast(id);
            }, TOAST_EXIT_FALLBACK_MS);
            removalIds.current.set(id, removalId);
        },
        [clearRemovalTimer, clearTimer, removeToast, setToastItems],
    );

    const clear = useCallback(() => {
        timeoutIds.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
        timeoutIds.current.clear();
        timers.current.clear();
        removalIds.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
        removalIds.current.clear();
        setToastItems(() => []);
    }, [setToastItems]);

    const scheduleDismiss = useCallback(
        (item: ToastItem, remainingMs?: number) => {
            stopTimer(item.id);
            if (item.duration === null) {
                timers.current.delete(item.id);
                return;
            }
            const duration = remainingMs ?? item.duration ?? DEFAULT_TOAST_DURATION;
            if (duration <= 0) {
                dismiss(item.id);
                return;
            }
            timers.current.set(item.id, {
                startedAt: Date.now(),
                remaining: duration,
            });
            const timeoutId = window.setTimeout(() => dismiss(item.id), duration);
            timeoutIds.current.set(item.id, timeoutId);
        },
        [dismiss, stopTimer],
    );

    const pauseDismiss = useCallback(
        (id: number) => {
            const timer = timers.current.get(id);
            if (!timer || !timeoutIds.current.has(id)) return;
            stopTimer(id);
            timers.current.set(id, {
                startedAt: timer.startedAt,
                remaining: Math.max(0, timer.remaining - (Date.now() - timer.startedAt)),
            });
        },
        [stopTimer],
    );

    const resumeDismiss = useCallback(
        (id: number) => {
            if (timeoutIds.current.has(id)) return;
            const item = itemsRef.current.find((currentItem) => currentItem.id === id);
            const timer = timers.current.get(id);
            if (!item || !timer || item.state === 'closing') return;
            scheduleDismiss(item, timer.remaining);
        },
        [scheduleDismiss],
    );

    const push = useCallback(
        (input: ToastInput, tone?: ToastTone) => {
            const normalized = normalizeToast(input, tone, defaultPosition);
            const existingItem = normalized.dedupeKey
                ? itemsRef.current.find((item) => item.dedupeKey === normalized.dedupeKey)
                : null;
            if (existingItem) clearRemovalTimer(existingItem.id);
            const item = {
                ...normalized,
                id: existingItem?.id ?? nextId.current++,
                createdAt: Date.now(),
                state: 'open' as const,
            };

            setToastItems((current) => {
                const nextItems = existingItem
                    ? current.map((currentItem) =>
                          currentItem.id === existingItem.id ? item : currentItem,
                      )
                    : [...current, item];
                return limitToastItems(nextItems, maxVisible);
            });
            scheduleDismiss(item);
            return item.id;
        },
        [clearRemovalTimer, defaultPosition, maxVisible, scheduleDismiss, setToastItems],
    );

    const value = useMemo(
        () => ({
            push,
            success: (input: ToastInput) => push(input, 'success'),
            error: (input: ToastInput) => push(input, 'danger'),
            warning: (input: ToastInput) => push(input, 'warning'),
            info: (input: ToastInput) => push(input, 'info'),
            dismiss,
            clear,
        }),
        [clear, dismiss, push],
    );

    useEffect(() => clear, [clear]);

    return (
        <ToastContext.Provider value={value}>
            {children}
            {items.length ? <Portal>
                {toastPositions.map((position) => {
                    const positionItems = items.filter((item) => item.position === position);
                    if (positionItems.length === 0) return null;
                    return (
                        <div
                            key={position}
                            className="oui-toast-stack"
                            data-oui-toast-stack=""
                            data-position={position}
                            data-testid={testId ? `${testId}-${position}` : undefined}
                            aria-live={modal ? undefined : 'polite'}
                            aria-relevant="additions text"
                            aria-hidden={modal ? true : undefined}
                            inert={modal !== null}
                            style={{ zIndex: overlay.zIndex.toast }}
                        >
                            {positionItems.map((item) => (
                                <ToastCard
                                    key={item.id}
                                    item={item}
                                    modal={modal}
                                    onDismiss={dismiss}
                                    onPause={pauseDismiss}
                                    onResume={resumeDismiss}
                                    onExited={removeToast}
                                    testId={testId ? `${testId}-${item.id}` : undefined}
                                />
                            ))}
                        </div>
                    );
                })}
            </Portal> : null}
        </ToastContext.Provider>
    );
}

export function useToast() {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error('useToast must be used inside ToastProvider');
    }
    return context;
}

function ToastCard({
    item,
    modal,
    onDismiss,
    onPause,
    onResume,
    onExited,
    testId,
}: {
    item: ToastItem;
    modal: HTMLElement | null;
    onDismiss: (id: number) => void;
    onPause: (id: number) => void;
    onResume: (id: number) => void;
    onExited: (id: number) => void;
    testId?: string;
}) {
    const { copy } = useOrcestrUiLocale();
    const contentRef = useRef<HTMLDivElement | null>(null);
    const role = item.tone === 'danger' ? 'alert' : 'status';
    const interactive = modal === null && item.state === 'open';
    const duration = toastDuration(item);
    const hasProgress = item.duration !== null && duration > 0;
    const icon = item.icon === false ? null : (item.icon ?? toastIcon(item.tone));
    const style = {
        ...(item.progressColor ? { '--oui-toast-progress-color': item.progressColor } : null),
    } as CSSProperties;
    return <>
        <div
            className="oui-toast-viewport oui-toast-frame"
            data-position={item.position}
            data-state={item.state}
            style={style}
            onAnimationEnd={(event) => {
                if (event.animationName === 'ouiToastOut') {
                    onExited(item.id);
                }
            }}
        >
            <div
                className="oui-toast"
                data-tone={item.tone}
                data-state={item.state}
                data-position={item.position}
                data-clickable={!interactive || item.dismissible === false ? undefined : 'true'}
                data-testid={testId}
                role={role}
                onMouseEnter={() => onPause(item.id)}
                onMouseLeave={() => onResume(item.id)}
                onClick={() => {
                    if (interactive && item.dismissible !== false) onDismiss(item.id);
                }}
            >
                <div className="oui-toast-content">
                    {icon ? (
                        <span className="oui-toast-icon" data-tone={item.tone}>
                            {icon}
                        </span>
                    ) : null}
                    <div ref={contentRef} className="oui-toast-main">
                        <div className="oui-toast-title">{item.title}</div>
                        {item.message ? (
                            <div className="oui-toast-message">{item.message}</div>
                        ) : null}
                    </div>
                </div>
                {item.closeButton ? (
                    <IconButton
                        className="oui-toast-close"
                        size={1}
                        v="ghost"
                        icon={<LuX size={14} />}
                        aria-label={copy.common.dismissNotification}
                        disabled={!interactive}
                        onClick={(event) => {
                            event.stopPropagation();
                            if (interactive) onDismiss(item.id);
                        }}
                    />
                ) : null}
                {item.action ? (
                    <Button
                        className="oui-toast-action"
                        size={1}
                        v="surface"
                        tone={item.tone}
                        disabled={!interactive}
                        onClick={(event) => {
                            event.stopPropagation();
                            if (!interactive) return;
                            item.action?.onClick();
                            if (item.action?.closeOnClick !== false) {
                                onDismiss(item.id);
                            }
                        }}
                    >
                        {item.action.label}
                    </Button>
                ) : null}
                {hasProgress ? (
                    <span
                        key={item.createdAt}
                        className="oui-toast-progress"
                        style={{ '--oui-toast-duration': `${duration}ms` } as CSSProperties}
                    />
                ) : null}
            </div>
        </div>
        {modal && item.state === 'open' ? (
            <ToastModalAnnouncement target={modal} contentRef={contentRef} role={role} />
        ) : null}
    </>;
}

function ToastModalAnnouncement({ target, contentRef, role }: {
    target: HTMLElement;
    contentRef: RefObject<HTMLElement | null>;
    role: 'alert' | 'status';
}) {
    const [text, setText] = useState('');

    useEffect(() => {
        const content = contentRef.current;
        if (!content) return;
        const announce = () => setText(Array.from(content.children, (child) => child.textContent).join(' '));
        announce();
        const observer = new MutationObserver(announce);
        observer.observe(content, { characterData: true, childList: true, subtree: true });
        return () => observer.disconnect();
    }, [contentRef]);

    return createPortal(<div role={role} style={announcementStyle}>{text}</div>, target);
}

function toastDuration(item: ToastItem) {
    return item.duration ?? DEFAULT_TOAST_DURATION;
}

function toastIcon(tone: ToastTone) {
    const size = 26;
    if (tone === 'success') return <LuCircleCheck size={size} />;
    if (tone === 'warning') return <LuCircleAlert size={size} />;
    if (tone === 'danger') return <LuCircleX size={size} />;
    return <LuInfo size={size} />;
}

function limitToastItems(items: ToastItem[], maxVisible: number) {
    if (maxVisible <= 0) return items;
    const buckets = new Map<ToastPosition, ToastItem[]>();
    for (const item of items) {
        const bucket = buckets.get(item.position) ?? [];
        bucket.push(item);
        buckets.set(item.position, bucket);
    }

    const visibleIds = new Set<number>();
    for (const bucket of buckets.values()) {
        for (const item of bucket.slice(-maxVisible)) {
            visibleIds.add(item.id);
        }
    }

    return items.filter((item) => visibleIds.has(item.id));
}
