'use client';

import type { ComponentProps, ReactNode } from 'react';
import { LuEllipsis, LuEllipsisVertical } from 'react-icons/lu';
import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import { IconButton } from '../IconButton/IconButton.js';
import { Menu } from '../Menu/Menu.js';

export { Menu as ActionMenu, type MenuItem as ActionMenuItem } from '../Menu/Menu.js';
export type { OrcestrActionItem } from '../Action/ActionTypes.js';

export type ActionDropdownMenuProps = Omit<ComponentProps<typeof Menu>, 'trigger'> & {
    trigger?: ReactNode;
    ariaLabel?: string;
    orientation?: 'horizontal' | 'vertical';
};

export function ActionDropdownMenu({
    trigger,
    ariaLabel,
    orientation = 'horizontal',
    items,
    ...menuProps
}: ActionDropdownMenuProps) {
    const { copy } = useOrcestrUiLocale();

    if (items.length === 0 && trigger === undefined) return null;

    const Ellipsis = orientation === 'vertical' ? LuEllipsisVertical : LuEllipsis;

    return (
        <Menu
            {...menuProps}
            items={items}
            trigger={trigger === undefined ? (
                <IconButton
                    size={2}
                    v="ghost"
                    tone="neutral"
                    round
                    aria-label={ariaLabel ?? copy.common.actions}
                    aria-haspopup="menu"
                    icon={<Ellipsis size={18} aria-hidden />}
                />
            ) : trigger}
        />
    );
}
