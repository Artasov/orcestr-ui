import type { HTMLAttributes } from 'react';

export type SelectionFieldProps = Pick<
    HTMLAttributes<HTMLElement>,
    'id' | 'aria-label' | 'aria-labelledby' | 'aria-describedby' | 'aria-invalid' | 'aria-required'
> & { required?: boolean };
