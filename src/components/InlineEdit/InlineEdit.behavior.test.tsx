import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';
import { InlineEditField, InlineEditMultiField } from './InlineEdit.js';

const restoreDom = setupDom();
const { cleanup, render, screen } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');

afterEach(cleanup);
after(restoreDom);

test('nested inline edit buttons keep their own keyboard and click actions', async () => {
    const user = userEvent.setup();
    const actions: string[] = [];
    render(<InlineEditMultiField onOpen={() => actions.push('open')}>
        <span>Order</span>
        <button type="button" onClick={() => actions.push('details')}>Details</button>
    </InlineEditMultiField>);

    await user.tab();
    await user.keyboard('{Enter}');
    await user.tab();
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('button', { name: 'Details' }));
    await user.click(screen.getByText('Order'));
    assert.deepEqual(actions, ['open', 'details', 'details', 'open']);
});

test('editable=false blocks opening either inline editor', async () => {
    const user = userEvent.setup();
    let opened = 0;
    const onOpen = () => { opened += 1; };
    render(<>
        <InlineEditField editable={false} label="Single" onOpen={onOpen} />
        <InlineEditMultiField editable={false} empty="Multiple" onOpen={onOpen} />
    </>);

    assert.equal((screen.getByRole('button', { name: 'Single' }) as HTMLButtonElement).disabled, true);
    assert.equal(screen.queryByRole('button', { name: 'Multiple' }), null);
    await user.click(screen.getByText('Single'));
    await user.click(screen.getByText('Multiple'));
    assert.equal(opened, 0);
});
