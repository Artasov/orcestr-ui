import { useEffect, type RefObject } from 'react';

export function useNativeFormReset<T extends HTMLInputElement | HTMLTextAreaElement>(
    ref: RefObject<T | null>,
    uncontrolled: boolean,
    formId: string | undefined,
    onReset: (control: T) => void,
) {
    useEffect(() => {
        const control = ref.current;
        const form = control?.form;
        if (!uncontrolled || !control || !form) return;

        const handleReset = (event: Event) => {
            // The native reset updates the control after dispatching the event.
            queueMicrotask(() => {
                if (!event.defaultPrevented && ref.current === control) onReset(control);
            });
        };
        form.addEventListener('reset', handleReset);
        return () => form.removeEventListener('reset', handleReset);
    }, [formId, onReset, ref, uncontrolled]);
}
