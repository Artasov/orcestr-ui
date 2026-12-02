import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, fireEvent, render, screen } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');
const { Modal } = await import('../Modal/Modal.js');
const { OrcestrUiProvider } = await import('../../provider/OrcestrUiProvider.js');
const { IconButtonTooltip, InfoIconButtonTooltip, WarningIconButtonTooltip } =
    await import('./IconButtonTooltip.js');

afterEach(cleanup);
after(restoreDom);

test('a help button opens on press, preserves its description and dismisses on outside press', () => {
    render(
        <OrcestrUiProvider locale="en">
            <span id="description">Calculation</span>
            <button type="button">Outside</button>
            <WarningIconButtonTooltip
                content="A required value is missing"
                aria-describedby="description"
                testId="warning-help"
                tooltipClassName="custom-tooltip"
            />
        </OrcestrUiProvider>,
    );
    const trigger = screen.getByRole('button', { name: 'Details' });
    assert.equal(screen.getByTestId('warning-help'), trigger);
    assert.equal(trigger.dataset.tone, 'warning');
    assert.equal(trigger.getAttribute('aria-describedby'), 'description');
    assert.ok(trigger.querySelector('svg[aria-hidden="true"]'));

    fireEvent.click(trigger);
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');
    const tooltip = document.querySelector('[role="tooltip"]');
    assert.ok(tooltip);
    assert.equal(tooltip.textContent, 'A required value is missing');
    assert.ok(tooltip.classList.contains('oui-icon-button-tooltip'));
    assert.ok(tooltip.classList.contains('custom-tooltip'));
    assert.equal(trigger.getAttribute('aria-describedby'), `description ${tooltip.id}`);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    fireEvent.click(trigger);
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');
    fireEvent.click(trigger);
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
});

test('keyboard help dismisses with Escape before the containing modal', async () => {
    const user = userEvent.setup();
    const closeCalls: boolean[] = [];
    render(
        <OrcestrUiProvider locale="en">
            <Modal open ariaLabel="Order" onOpenChange={(open) => closeCalls.push(open)}>
                <button type="button">Order overview</button>
                <InfoIconButtonTooltip content="Delivery requirements" ariaLabel="About delivery" />
            </Modal>
        </OrcestrUiProvider>,
    );
    const trigger = screen.getByRole('button', { name: 'About delivery' });
    await user.tab();
    assert.equal(document.activeElement, trigger);
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');

    await user.keyboard('{Escape}');
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(closeCalls, []);
    await user.keyboard('{Enter}');
    assert.equal(trigger.getAttribute('aria-expanded'), 'true');
    await user.keyboard(' ');
    assert.equal(trigger.getAttribute('aria-expanded'), 'false');

    await user.keyboard('{Escape}');
    assert.deepEqual(closeCalls, [false]);
});

test('an action button invokes its action and keeps hover-only help', () => {
    let calls = 0;
    render(
        <OrcestrUiProvider locale="en">
            <IconButtonTooltip
                content="Refreshes results"
                aria-label="Refresh"
                onClick={() => calls++}
                delayDuration={0}
            />
        </OrcestrUiProvider>,
    );
    const trigger = screen.getByRole('button', { name: 'Refresh' });
    fireEvent.click(trigger);
    assert.equal(calls, 1);
    assert.equal(trigger.getAttribute('aria-expanded'), null);
    assert.equal(document.querySelector('[role="tooltip"]'), null);

    fireEvent.mouseEnter(trigger);
    assert.equal(document.querySelector('[role="tooltip"]')?.textContent, 'Refreshes results');
});
