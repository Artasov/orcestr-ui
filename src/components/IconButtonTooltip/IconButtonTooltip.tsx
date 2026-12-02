'use client';

import { forwardRef, type ReactNode } from 'react';
import { IoWarning } from 'react-icons/io5';

import { useOrcestrUiLocale } from '../../locale/LocaleProvider.js';
import { cn } from '../../utils/cn.js';
import { IconButton, type IconButtonProps } from '../IconButton/IconButton.js';
import { Tooltip, type TooltipProps } from '../Tooltip/Tooltip.js';

export type IconButtonTooltipProps = Omit<IconButtonProps, 'asChild' | 'children' | 'content'> &
    Pick<TooltipProps, 'content' | 'side' | 'align' | 'sideOffset' | 'delayDuration' | 'closeDelay'> & {
        ariaLabel?: string;
        iconSize?: number;
        tooltipClassName?: string;
    };

export const IconButtonTooltip = forwardRef<HTMLButtonElement, IconButtonTooltipProps>(
    function IconButtonTooltip(
        {
            content,
            ariaLabel,
            'aria-label': nativeLabel,
            'aria-labelledby': labelledBy,
            icon,
            iconSize = 15,
            size = '1',
            v = 'ghost',
            onClick,
            side,
            align,
            sideOffset,
            delayDuration = onClick ? 300 : 200,
            closeDelay,
            tooltipClassName,
            ...buttonProps
        },
        ref,
    ) {
        const { copy } = useOrcestrUiLocale();

        return (
            <Tooltip
                content={content}
                side={side}
                align={align}
                sideOffset={sideOffset}
                delayDuration={delayDuration}
                closeDelay={closeDelay}
                activateOnPress={!onClick}
                className={cn('oui-icon-button-tooltip', tooltipClassName)}
            >
                <IconButton
                    {...buttonProps}
                    ref={ref}
                    size={size}
                    v={v}
                    icon={icon ?? <InfoGlyph size={iconSize} />}
                    aria-label={
                        nativeLabel ?? ariaLabel ?? (labelledBy ? undefined : copy.common.details)
                    }
                    aria-labelledby={labelledBy}
                    onClick={onClick ?? ((event) => event.stopPropagation())}
                />
            </Tooltip>
        );
    },
);

export const InfoIconButtonTooltip = IconButtonTooltip;
export type InfoIconButtonTooltipProps = IconButtonTooltipProps;

export const WarningIconButtonTooltip = forwardRef<HTMLButtonElement, IconButtonTooltipProps>(
    function WarningIconButtonTooltip({ icon, iconSize = 15, className, ...props }, ref) {
        return (
            <IconButtonTooltip
                tone="warning"
                {...props}
                ref={ref}
                className={cn('oui-warning-icon-button-tooltip', className)}
                icon={icon ?? <IoWarning size={iconSize} aria-hidden="true" focusable="false" />}
            />
        );
    },
);
export type WarningIconButtonTooltipProps = IconButtonTooltipProps;

function InfoGlyph({ size }: { size: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ display: 'block' }}
            aria-hidden="true"
            focusable="false"
        >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 11v5" />
            <circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none" />
        </svg>
    );
}
