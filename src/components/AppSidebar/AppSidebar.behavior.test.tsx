import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, render, waitFor } = await import('@testing-library/react');
const { AppSidebar } = await import('./AppSidebar.js');

afterEach(cleanup);
after(restoreDom);

test('the active indicator follows a reordered item without a resize', async () => {
    const active = { key: 'active', label: 'Active', active: true };
    const other = { key: 'other', label: 'Other' };
    const prototype = window.HTMLElement.prototype;
    const geometry = {
        offsetHeight: Object.getOwnPropertyDescriptor(prototype, 'offsetHeight')!,
        offsetParent: Object.getOwnPropertyDescriptor(prototype, 'offsetParent')!,
        offsetTop: Object.getOwnPropertyDescriptor(prototype, 'offsetTop')!,
    };

    Object.defineProperties(prototype, {
        offsetHeight: {
            configurable: true,
            get: () => 40,
        },
        offsetParent: {
            configurable: true,
            get(this: HTMLElement) {
                return this.parentElement;
            },
        },
        offsetTop: {
            configurable: true,
            get(this: HTMLElement) {
                if (!this.matches('.oui-app-sidebar-item') || !this.parentElement) return 0;
                return Array.from(this.parentElement.children).indexOf(this) * 40;
            },
        },
    });

    try {
        const view = render(<AppSidebar groups={[{ key: 'nav', items: [active, other] }]} />);
        const indicator = view.container.querySelector<HTMLElement>('.oui-app-sidebar-indicator');
        assert.ok(indicator);
        await waitFor(() => assert.equal(indicator.dataset.ready, 'true'));
        assert.equal(indicator.style.transform, 'translateY(0px)');

        view.rerender(<AppSidebar groups={[{ key: 'nav', items: [other, active] }]} />);
        await waitFor(() => assert.equal(indicator.style.transform, 'translateY(40px)'));
    } finally {
        Object.defineProperties(prototype, geometry);
    }
});
