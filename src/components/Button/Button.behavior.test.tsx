import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, render, screen } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');

afterEach(cleanup);
after(restoreDom);

const { Button } = await import('./Button.js');
const { IconButton } = await import('../IconButton/IconButton.js');

test('asChild composes handlers and blocks disabled link activation', async () => {
    const calls: string[] = [];
    const user = userEvent.setup();
    const { rerender } = render(
        <Button asChild onClick={() => calls.push('button')}>
            <a href="#target" onClick={() => calls.push('link')}>
                Open
            </a>
        </Button>,
    );

    await user.click(screen.getByRole('link', { name: 'Open' }));
    assert.deepEqual(calls, ['link', 'button']);
    assert.equal(screen.getByRole('link', { name: 'Open' }).hasAttribute('type'), false);

    rerender(
        <Button asChild disabled onClick={() => calls.push('disabled-button')}>
            <a href="#other" onClick={() => calls.push('disabled-link')}>
                Disabled
            </a>
        </Button>,
    );
    await user.click(screen.getByText('Disabled'));
    assert.deepEqual(calls, ['link', 'button']);
    assert.equal(screen.getByText('Disabled').getAttribute('aria-disabled'), 'true');
});

test('native buttons in Button and IconButton slots inherit the configured form behavior', async () => {
    const user = userEvent.setup();
    const submits: string[] = [];
    for (const [name, Control] of [['Button', Button], ['IconButton', IconButton]] as const) {
        const { unmount } = render(
            <form onSubmit={(event) => { event.preventDefault(); submits.push(name); }}>
                <Control asChild type="button"><button>Open editor</button></Control>
                <Control asChild type="submit"><button>Save</button></Control>
                <Control asChild type="submit"><button type="button">Preview</button></Control>
            </form>,
        );
        await user.click(screen.getByRole('button', { name: 'Open editor' }));
        await user.click(screen.getByRole('button', { name: 'Preview' }));
        assert.equal(submits.filter((entry) => entry === name).length, 0);
        await user.click(screen.getByRole('button', { name: 'Save' }));
        assert.equal(submits.filter((entry) => entry === name).length, 1);
        unmount();
    }
});
