'use client';

import {
    forwardRef,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type ReactNode,
} from 'react';
import { LuX } from 'react-icons/lu';

import { cn } from '../../utils/cn.js';
import { useReducedMotion } from '../../hooks/useReducedMotion.js';
import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import { composeRefs } from '../../utils/composeRefs.js';
import { splitSystemProps, type SystemProps } from '../../theme/systemProps.js';
import { IconButton } from '../IconButton/IconButton.js';
import { Spinner } from '../Spinner/Spinner.js';

export type InlineEditFieldProps = SystemProps & {
    label: ReactNode;
    meta?: ReactNode;
    action?: ReactNode;
    editable?: boolean;
    busy?: boolean;
    disabled?: boolean;
    clearable?: boolean;
    onClear?: () => void;
    onOpen?: () => void;
    clearLabel?: string;
    flash?: number;
    className?: string;
    style?: CSSProperties;
    testId?: string;
};

export const InlineEditField = forwardRef<HTMLDivElement, InlineEditFieldProps>(
    function InlineEditField(
        {
            label,
            meta,
            action,
            editable = true,
            busy = false,
            disabled = false,
            clearable = false,
            onClear,
            onOpen,
            clearLabel,
            flash = 0,
            className,
            style,
            testId,
            ...props
        },
        ref,
    ) {
        const innerRef = useRef<HTMLDivElement | null>(null);
        const { copy } = useOrcestrUiLocale();
        const labelRef = useRef<HTMLButtonElement | null>(null);
        const extraRef = useRef<HTMLSpanElement | null>(null);
        const actionsRef = useRef<HTMLSpanElement | null>(null);
        const [compact, setCompact] = useState(false);
        const reducedMotion = useReducedMotion();
        const { systemStyle, restProps } = splitSystemProps(props);

        useEffect(() => {
            if (!flash) return;
            const element = innerRef.current;
            if (!element) return;
            element.scrollIntoView({
                behavior: reducedMotion ? 'auto' : 'smooth',
                block: 'center',
            });
            if (reducedMotion) return;
            element.animate(
                [
                    {
                        backgroundColor: 'transparent',
                        boxShadow: '0 0 0 0 var(--oui-primary-surface)',
                    },
                    {
                        backgroundColor: 'var(--oui-primary-surface)',
                        boxShadow: '0 0 0 4px var(--oui-primary-surface)',
                    },
                    {
                        backgroundColor: 'transparent',
                        boxShadow: '0 0 0 0 var(--oui-primary-surface)',
                    },
                    {
                        backgroundColor: 'var(--oui-primary-surface)',
                        boxShadow: '0 0 0 4px var(--oui-primary-surface)',
                    },
                    {
                        backgroundColor: 'transparent',
                        boxShadow: '0 0 0 0 var(--oui-primary-surface)',
                    },
                ],
                { duration: 1400, easing: 'ease-in-out' },
            );
        }, [flash, reducedMotion]);

        const showActions = editable && (!disabled || busy);

        useLayoutEffect(() => {
            const wrapper = innerRef.current;
            if (!wrapper) return;

            const updateLayout = () => {
                const availableWidth = wrapper.parentElement?.clientWidth || wrapper.clientWidth;
                const labelWidth = labelRef.current?.scrollWidth ?? 0;
                const extraWidth = extraRef.current?.offsetWidth ?? 0;
                const actionsWidth = actionsRef.current?.offsetWidth ?? 0;
                const visibleGaps = (extraWidth > 0 ? 6 : 0) + (actionsWidth > 0 ? 6 : 0);
                const wideWidth = labelWidth + extraWidth + actionsWidth + visibleGaps + 8;

                setCompact(wideWidth > availableWidth);
            };

            updateLayout();

            const observer = new ResizeObserver(updateLayout);
            observer.observe(wrapper);
            if (wrapper.parentElement) observer.observe(wrapper.parentElement);
            if (labelRef.current) observer.observe(labelRef.current);
            if (extraRef.current) observer.observe(extraRef.current);
            if (actionsRef.current) observer.observe(actionsRef.current);

            return () => observer.disconnect();
        }, [label, meta, action, clearable, editable, disabled, busy]);

        return (
            <div
                ref={composeRefs(innerRef, ref)}
                className={cn('oui-inline-edit', compact && 'oui-inline-edit-compact', className)}
                data-busy={busy ? 'true' : undefined}
                data-disabled={disabled ? 'true' : undefined}
                data-testid={testId}
                style={{ ...systemStyle, ...style }}
                {...restProps}
            >
                <button
                    ref={labelRef}
                    type="button"
                    className="oui-inline-edit-label"
                    disabled={!editable || !onOpen || disabled}
                    onClick={onOpen}
                >
                    {label}
                </button>
                {meta || showActions ? (
                    <div className="oui-inline-edit-meta">
                        {meta ? (
                            <span ref={extraRef} className="oui-inline-edit-extra">
                                {meta}
                            </span>
                        ) : null}
                        {showActions ? (
                            <span ref={actionsRef} className="oui-inline-edit-actions">
                                {busy ? <Spinner size={1} /> : action}
                                {clearable && !busy ? (
                                    <IconButton
                                        type="button"
                                        v="ghost"
                                        tone="neutral"
                                        size={1}
                                        aria-label={clearLabel ?? copy.common.clear}
                                        className="oui-inline-edit-action"
                                        onClick={onClear}
                                    >
                                        <LuX />
                                    </IconButton>
                                ) : null}
                            </span>
                        ) : null}
                    </div>
                ) : null}
            </div>
        );
    },
);

export type InlineEditMultiFieldProps = SystemProps & {
    children?: ReactNode;
    empty?: ReactNode;
    action?: ReactNode;
    col?: boolean;
    editable?: boolean;
    busy?: boolean;
    disabled?: boolean;
    onOpen?: () => void;
    flash?: number;
    className?: string;
    style?: CSSProperties;
    testId?: string;
};

export const InlineEditMultiField = forwardRef<HTMLDivElement, InlineEditMultiFieldProps>(
    function InlineEditMultiField(
        {
            children,
            empty,
            action,
            col = false,
            editable = true,
            busy = false,
            disabled = false,
            onOpen,
            flash = 0,
            className,
            style,
            testId,
            ...props
        },
        ref,
    ) {
        const innerRef = useRef<HTMLDivElement | null>(null);
        const reducedMotion = useReducedMotion();
        const { systemStyle, restProps } = splitSystemProps(props);

        useEffect(() => {
            if (!flash) return;
            const element = innerRef.current;
            if (!element) return;
            element.scrollIntoView({
                behavior: reducedMotion ? 'auto' : 'smooth',
                block: 'center',
            });
            if (reducedMotion) return;
            element.animate(
                [
                    {
                        backgroundColor: 'transparent',
                        boxShadow: '0 0 0 0 var(--oui-primary-surface)',
                    },
                    {
                        backgroundColor: 'var(--oui-primary-surface)',
                        boxShadow: '0 0 0 4px var(--oui-primary-surface)',
                    },
                    {
                        backgroundColor: 'transparent',
                        boxShadow: '0 0 0 0 var(--oui-primary-surface)',
                    },
                ],
                { duration: 1000, easing: 'ease-in-out' },
            );
        }, [flash, reducedMotion]);

        const showActions = editable && (!disabled || busy);
        const openEditor = editable && !disabled ? onOpen : undefined;

        return (
            <div
                ref={composeRefs(innerRef, ref)}
                className={cn('oui-inline-edit-multi', className)}
                data-col={col ? 'true' : undefined}
                data-busy={busy ? 'true' : undefined}
                data-disabled={disabled ? 'true' : undefined}
                data-clickable={openEditor ? 'true' : undefined}
                data-testid={testId}
                role={openEditor ? 'button' : undefined}
                tabIndex={openEditor ? 0 : undefined}
                style={{ ...systemStyle, ...style }}
                onClick={(event) => {
                    if (!openEditor || event.defaultPrevented) return;
                    const target = event.target;
                    const ElementConstructor = event.currentTarget.ownerDocument.defaultView?.Element;
                    if (!ElementConstructor || !(target instanceof ElementConstructor) || !event.currentTarget.contains(target)) return;
                    const control = target.closest(
                        'button, a[href], input, select, textarea, [contenteditable], [role="button"], [tabindex]',
                    );
                    if (!control || control === event.currentTarget) openEditor();
                }}
                onKeyDown={(event) => {
                    if (!openEditor || event.defaultPrevented || event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openEditor();
                    }
                }}
                {...restProps}
            >
                <div className="oui-inline-edit-multi-items">
                    {children ?? <span className="oui-inline-edit-empty">{empty}</span>}
                </div>
                {showActions ? (
                    <div className="oui-inline-edit-multi-actions">
                        {busy ? <Spinner size={1} /> : action}
                    </div>
                ) : null}
            </div>
        );
    },
);
