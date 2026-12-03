import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { useState } from 'react';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, render, screen } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');
const { OrcestrUiProvider } = await import('../../provider/OrcestrUiProvider.js');
const { CommandPalette } = await import('./CommandPalette.js');

afterEach(cleanup);
after(restoreDom);

test('Ctrl+K lets the user type a query immediately and returns focus to the opener', async (context) => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value() {} });
    context.after(() => Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView'));

    function Example() {
        const [open, setOpen] = useState(false);
        return (
            <OrcestrUiProvider locale="en">
                <button>Original control</button>
                <CommandPalette
                    open={open}
                    onOpenChange={setOpen}
                    items={[{ key: 'invoices', label: 'Invoices' }, { key: 'settings', label: 'Settings' }]}
                    onSelect={() => undefined}
                />
            </OrcestrUiProvider>
        );
    }

    render(<Example />);
    const user = userEvent.setup();
    const opener = screen.getByRole('button', { name: 'Original control' });
    opener.focus();
    await user.keyboard('{Control>}k{/Control}invo');
    const search = screen.getByRole<HTMLInputElement>('combobox');
    assert.equal(document.activeElement, search);
    assert.equal(search.value, 'invo');
    assert.ok(screen.getByRole('option', { name: 'Invoices' }));
    await user.keyboard('{Escape}{Escape}');
    assert.equal(document.activeElement, opener);
});
