'use client';

import {
    forwardRef,
    useCallback,
    useRef,
    useState,
    type ChangeEvent,
    type InputHTMLAttributes,
    type ReactNode,
} from 'react';

import { cn } from '../../utils/cn.js';
import { useNativeFormReset } from '../../hooks/useNativeFormReset.js';
import { composeRefs } from '../../utils/composeRefs.js';

export type SwitchProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
    label?: ReactNode;
    onCheckedChange?: (checked: boolean) => void;
    testId?: string;
};

export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(
    {
        className,
        label,
        children,
        checked,
        defaultChecked,
        disabled,
        onChange,
        onCheckedChange,
        testId,
        dangerouslySetInnerHTML: _dangerouslySetInnerHTML,
        ...props
    },
    ref,
) {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [internalChecked, setInternalChecked] = useState(Boolean(defaultChecked));
    const actualChecked = checked ?? internalChecked;
    const handleReset = useCallback((input: HTMLInputElement) => setInternalChecked(input.checked), []);
    useNativeFormReset(inputRef, checked === undefined, props.form, handleReset);
    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        if (checked === undefined) setInternalChecked(event.target.checked);
        onChange?.(event);
        onCheckedChange?.(event.target.checked);
    };

    return (
        <label
            className={cn('oui-switch', className)}
            data-checked={actualChecked ? 'true' : undefined}
            data-disabled={disabled ? 'true' : undefined}
            data-testid={testId}
        >
            <input
                ref={composeRefs(inputRef, ref)}
                type="checkbox"
                checked={checked}
                defaultChecked={checked === undefined ? defaultChecked : undefined}
                disabled={disabled}
                onChange={handleChange}
                {...props}
            />
            <span className="oui-switch-track">
                <span className="oui-switch-thumb" />
            </span>
            {label || children ? <span>{label ?? children}</span> : null}
        </label>
    );
});
