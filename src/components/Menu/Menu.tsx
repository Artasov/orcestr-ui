'use client';

import {
    Fragment,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent as ReactKeyboardEvent,
    type ReactNode,
} from 'react';
import { LuChevronRight, LuInfo } from 'react-icons/lu';

import { useListNavigation } from '../../hooks/useListNavigation.js';
import { usePresence } from '../../hooks/usePresence.js';
import { useTypeahead } from '../../hooks/useTypeahead.js';
import { cn } from '../../utils/cn.js';
import {
    actionItemText,
    isActionItemDisabled,
    type OrcestrActionItem,
} from '../Action/ActionTypes.js';
import { ActionConfirmModal } from '../Action/ActionConfirmModal.js';
import { Popover, type PopoverProps } from '../Popover/Popover.js';
import { Spinner } from '../Spinner/Spinner.js';
import { Tooltip } from '../Tooltip/Tooltip.js';
import { resolveMenuSubmenuPlacement, type MenuSubmenuPlacement } from './menuPlacement.js';

export type MenuItem = OrcestrActionItem;

export function Menu({
    trigger,
    items,
    className,
    align = 'end',
    side = 'bottom',
    sideOffset = 6,
    testId,
}: {
    trigger: ReactNode;
    items: ReadonlyArray<MenuItem>;
    className?: string;
    align?: PopoverProps['align'];
    side?: PopoverProps['side'];
    sideOffset?: number;
    testId?: string;
}) {
    const [open, setOpen] = useState(false);
    const [confirmItem, setConfirmItem] = useState<MenuItem | null>(null);

    if (items.length === 0) return trigger;

    return (
        <>
            <Popover
                open={open}
                onOpenChange={setOpen}
                trigger={trigger}
                className={cn('oui-menu oui-action-menu-content', className)}
                align={align}
                side={side}
                sideOffset={sideOffset}
                collisionPadding={12}
                testId={testId}
            >
                <MenuContent
                    items={items}
                    close={() => setOpen(false)}
                    requestConfirmation={setConfirmItem}
                    testId={testId ? `${testId}-list` : undefined}
                />
            </Popover>
            <ActionConfirmModal
                item={confirmItem}
                open={confirmItem !== null}
                onCancel={() => setConfirmItem(null)}
                onConfirm={() => {
                    confirmItem?.onSelect?.();
                    setConfirmItem(null);
                }}
            />
        </>
    );
}

export function MenuContent({
    items,
    close,
    requestConfirmation,
    autoFocus = true,
    testId,
}: {
    items: ReadonlyArray<MenuItem>;
    close: () => void;
    requestConfirmation: (item: MenuItem) => void;
    autoFocus?: boolean;
    testId?: string;
}) {
    const inlineSubmenus = useInlineMenuLayout();
    const reserveIconSpace = useMemo(() => menuHasIcons(items), [items]);
    return (
        <MenuList
            items={items}
            reserveIconSpace={reserveIconSpace}
            inlineSubmenus={inlineSubmenus}
            close={close}
            requestConfirmation={requestConfirmation}
            autoFocus={autoFocus}
            testId={testId}
        />
    );
}

function MenuList({
    items,
    reserveIconSpace,
    inlineSubmenus,
    close,
    requestConfirmation,
    autoFocus = false,
    onBack,
    id,
    labelledBy,
    testId,
}: {
    items: ReadonlyArray<MenuItem>;
    reserveIconSpace: boolean;
    inlineSubmenus: boolean;
    close: () => void;
    requestConfirmation: (item: MenuItem) => void;
    autoFocus?: boolean;
    onBack?: () => void;
    id?: string;
    labelledBy?: string;
    testId?: string;
}) {
    const listRef = useRef<HTMLDivElement | null>(null);
    const listId = useId();
    const [submenu, setSubmenu] = useState<{ key: string; focus: boolean } | null>(null);
    const [keyboardNavigation, setKeyboardNavigation] = useState(false);
    const navigationItems = useMemo(
        () =>
            items.map((item) => ({
                value: item.key,
                disabled: isActionItemDisabled(item) && !item.info,
                searchText: menuItemText(item),
            })),
        [items],
    );
    const navigation = useListNavigation(navigationItems, { highlightFirst: autoFocus && Boolean(onBack) });
    const highlightedIndex = items.findIndex((item) => item.key === navigation.highlightedValue);
    const highlightedItem = items[highlightedIndex];

    useLayoutEffect(() => {
        if (autoFocus) listRef.current?.focus({ preventScroll: true });
    }, [autoFocus]);

    const closeSubmenu = () => {
        setSubmenu(null);
        listRef.current?.focus({ preventScroll: true });
    };

    const openSubmenu = (key: string) => {
        navigation.setHighlightedValue(key);
        setSubmenu({ key, focus: true });
    };

    const selectItem = (item: MenuItem) => {
        if (isActionItemDisabled(item)) return;
        if (item.children?.length) {
            if (submenu?.key === item.key && submenu.focus) closeSubmenu();
            else openSubmenu(item.key);
            return;
        }
        if (item.confirm) {
            close();
            requestConfirmation(item);
            return;
        }
        item.onSelect?.();
        close();
    };

    const handleTypeahead = useTypeahead((query) => {
        const match = navigation.enabledItems.find((item) =>
            item.searchText?.toLowerCase().startsWith(query),
        );
        if (match) navigation.setHighlightedValue(match.value);
    });

    const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (event.target instanceof HTMLElement && event.target.closest('[role="menu"]') !== event.currentTarget) return;
        switch (event.key) {
            case 'ArrowDown':
                event.preventDefault();
                setKeyboardNavigation(true);
                navigation.move(1);
                break;
            case 'ArrowUp':
                event.preventDefault();
                setKeyboardNavigation(true);
                navigation.move(-1);
                break;
            case 'Home':
                event.preventDefault();
                setKeyboardNavigation(true);
                navigation.first();
                break;
            case 'End':
                event.preventDefault();
                setKeyboardNavigation(true);
                navigation.last();
                break;
            case 'ArrowRight':
                if (highlightedItem?.children?.length && !isActionItemDisabled(highlightedItem)) {
                    event.preventDefault();
                    openSubmenu(highlightedItem.key);
                }
                break;
            case 'ArrowLeft':
                if (onBack) {
                    event.preventDefault();
                    onBack();
                }
                break;
            case 'Enter':
            case ' ':
                event.preventDefault();
                if (highlightedItem) selectItem(highlightedItem);
                break;
            case 'Escape':
                if (event.defaultPrevented) break;
                event.preventDefault();
                (onBack ?? close)();
                break;
            default:
                if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
                    setKeyboardNavigation(true);
                    handleTypeahead(event.key);
                }
        }
    };

    return (
        <div
            ref={listRef}
            id={id}
            className="oui-menu-list"
            role="menu"
            tabIndex={onBack ? -1 : 0}
            aria-labelledby={labelledBy}
            aria-activedescendant={highlightedIndex >= 0 ? `${listId}-${highlightedIndex}` : undefined}
            data-oui-menu-submenu={onBack ? '' : undefined}
            data-testid={testId}
            onKeyDown={handleKeyDown}
        >
            {items.map((item, index) => (
                <Fragment key={item.key}>
                    {item.separatorBefore && index > 0 ? (
                        <div className="oui-menu-separator" role="separator" />
                    ) : null}
                    <MenuRow
                        item={item}
                        id={`${listId}-${index}`}
                        reserveIconSpace={reserveIconSpace}
                        inlineSubmenus={inlineSubmenus}
                        submenuOpen={submenu?.key === item.key}
                        submenuFocused={submenu?.key === item.key && submenu.focus}
                        close={close}
                        requestConfirmation={requestConfirmation}
                        highlighted={highlightedIndex === index}
                        keyboardNavigation={keyboardNavigation && !submenu?.focus}
                        onHover={() => {
                            setKeyboardNavigation(false);
                            if (inlineSubmenus || (submenu?.key === item.key && submenu.focus)) return;
                            navigation.setHighlightedValue(item.key);
                            if (submenu?.focus) listRef.current?.focus({ preventScroll: true });
                            setSubmenu(item.children?.length && !isActionItemDisabled(item)
                                ? { key: item.key, focus: false }
                                : null);
                        }}
                        onHoverEnd={() => {
                            if (inlineSubmenus || submenu?.focus) return;
                            navigation.reset();
                            if (submenu?.key === item.key) setSubmenu(null);
                        }}
                        onSelect={() => selectItem(item)}
                        onSubmenuBack={closeSubmenu}
                        testId={testId ? `${testId}-${item.key}` : undefined}
                    />
                </Fragment>
            ))}
        </div>
    );
}

function MenuRow({
    item,
    id,
    reserveIconSpace,
    inlineSubmenus,
    submenuOpen,
    submenuFocused,
    close,
    requestConfirmation,
    highlighted,
    keyboardNavigation,
    onHover,
    onHoverEnd,
    onSelect,
    onSubmenuBack,
    testId,
}: {
    item: MenuItem;
    id: string;
    reserveIconSpace: boolean;
    inlineSubmenus: boolean;
    submenuOpen: boolean;
    submenuFocused: boolean;
    close: () => void;
    requestConfirmation: (item: MenuItem) => void;
    highlighted: boolean;
    keyboardNavigation: boolean;
    onHover: () => void;
    onHoverEnd: () => void;
    onSelect: () => void;
    onSubmenuBack: () => void;
    testId?: string;
}) {
    const rowRef = useRef<HTMLDivElement | null>(null);
    const submenuRef = useRef<HTMLDivElement | null>(null);
    const [submenuPlacement, setSubmenuPlacement] = useState<MenuSubmenuPlacement>({
        side: 'right',
        shiftX: 0,
        shiftY: 0,
    });
    const hasChildren = Boolean(item.children?.length);
    const submenuPresence = usePresence(submenuOpen && !inlineSubmenus, 180);
    const submenuId = `${id}-submenu`;
    const infoId = `${id}-info`;

    useLayoutEffect(() => {
        if (!submenuPresence.present || inlineSubmenus) return;

        const updatePlacement = () => {
            const row = rowRef.current;
            const submenu = submenuRef.current;
            if (!row || !submenu) return;
            const rowRect = row.getBoundingClientRect();
            const submenuRect = submenu.getBoundingClientRect();

            setSubmenuPlacement((current) => {
                const next = resolveMenuSubmenuPlacement({
                    rowLeft: rowRect.left,
                    rowRight: rowRect.right,
                    submenuWidth: submenuRect.width,
                    submenuTop: submenuRect.top - current.shiftY,
                    submenuBottom: submenuRect.bottom - current.shiftY,
                    viewportWidth: window.innerWidth,
                    viewportHeight: window.innerHeight,
                });
                return next.side === current.side &&
                    next.shiftX === current.shiftX &&
                    next.shiftY === current.shiftY
                    ? current
                    : next;
            });
        };

        updatePlacement();
        window.addEventListener('resize', updatePlacement);
        window.addEventListener('scroll', updatePlacement, true);
        return () => {
            window.removeEventListener('resize', updatePlacement);
            window.removeEventListener('scroll', updatePlacement, true);
        };
    }, [inlineSubmenus, submenuPresence.present]);

    const submenu = hasChildren && item.children ? (
        <MenuList
            items={item.children}
            reserveIconSpace={menuHasIcons(item.children)}
            inlineSubmenus={inlineSubmenus}
            close={close}
            requestConfirmation={requestConfirmation}
            autoFocus={submenuFocused}
            onBack={onSubmenuBack}
            id={submenuId}
            labelledBy={id}
            testId={testId ? `${testId}-subitems` : undefined}
        />
    ) : null;

    return (
        <div
            ref={rowRef}
            className="oui-menu-row"
            data-submenu-side={hasChildren ? submenuPlacement.side : undefined}
            onMouseEnter={onHover}
            onMouseLeave={onHoverEnd}
        >
            <button
                type="button"
                id={id}
                className="oui-menu-item"
                data-tone={item.tone}
                data-highlighted={highlighted ? 'true' : undefined}
                data-submenu-state={submenuOpen ? 'open' : 'closed'}
                data-loading={item.loading ? 'true' : undefined}
                data-testid={testId}
                aria-busy={item.loading ? 'true' : undefined}
                aria-haspopup={hasChildren ? 'menu' : undefined}
                aria-expanded={hasChildren ? submenuOpen : undefined}
                aria-controls={submenuOpen ? submenuId : undefined}
                aria-describedby={item.info ? infoId : undefined}
                disabled={isActionItemDisabled(item)}
                tabIndex={-1}
                onClick={(event) => {
                    event.stopPropagation();
                    onSelect();
                }}
                role="menuitem"
            >
                <MenuItemContent
                    item={item}
                    reserveIconSpace={reserveIconSpace}
                    keyboardInfo={keyboardNavigation ? highlighted : undefined}
                />
                {hasChildren ? (
                    <LuChevronRight className="oui-menu-sub-chevron" size={15} aria-hidden />
                ) : null}
            </button>
            {item.info ? <span id={infoId} hidden>{actionItemText(item.info) || item.info}</span> : null}
            {submenu ? (
                inlineSubmenus ? (
                    <div className="oui-menu-inline-subitems" data-state={submenuOpen ? 'open' : 'closed'}>
                        {submenuOpen ? submenu : null}
                    </div>
                ) : submenuPresence.present ? (
                    <div
                        ref={submenuRef}
                        className="oui-menu-subcontent oui-popover-content"
                        data-state={submenuPresence.state}
                        data-side={submenuPlacement.side}
                        aria-hidden={!submenuOpen}
                        inert={!submenuOpen}
                        data-testid={testId ? `${testId}-subcontent` : undefined}
                        style={
                            {
                                '--oui-menu-submenu-shift-x': `${submenuPlacement.shiftX}px`,
                                '--oui-menu-submenu-shift-y': `${submenuPlacement.shiftY}px`,
                            } as CSSProperties
                        }
                    >
                        {submenu}
                    </div>
                ) : null
            ) : null}
        </div>
    );
}

function MenuItemContent({
    item,
    reserveIconSpace,
    keyboardInfo,
}: {
    item: MenuItem;
    reserveIconSpace: boolean;
    keyboardInfo?: boolean;
}) {
    const [hoverInfo, setHoverInfo] = useState(false);
    return (
        <>
            <span className="oui-menu-item-main">
                {item.icon || item.loading || reserveIconSpace ? (
                    <span className="oui-menu-icon" aria-hidden={!item.icon && !item.loading}>
                        {item.loading ? <Spinner size={1} /> : item.icon}
                    </span>
                ) : null}
                <span className="oui-menu-label">{item.label}</span>
                {item.description ? (
                    <span className="oui-menu-description">{item.description}</span>
                ) : null}
            </span>
            {item.shortcut ? <span className="oui-menu-shortcut">{item.shortcut}</span> : null}
            {item.info ? (
                <Tooltip
                    content={item.info}
                    open={keyboardInfo ?? hoverInfo}
                    onOpenChange={keyboardInfo === undefined ? setHoverInfo : undefined}
                >
                    <span
                        className="oui-menu-info"
                        aria-hidden="true"
                        onPointerDown={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                        }}
                        onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                        }}
                    >
                        <LuInfo size={14} />
                    </span>
                </Tooltip>
            ) : null}
        </>
    );
}

function useInlineMenuLayout() {
    const [inlineSubmenus, setInlineSubmenus] = useState(false);

    useEffect(() => {
        const media = window.matchMedia('(max-width: 640px), (pointer: coarse)');
        const update = () => setInlineSubmenus(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);

    return inlineSubmenus;
}

function menuHasIcons(items: ReadonlyArray<MenuItem>): boolean {
    return items.some((item) => item.icon || (item.children && menuHasIcons(item.children)));
}

function menuItemText(item: MenuItem): string {
    return actionItemText(item.label);
}
