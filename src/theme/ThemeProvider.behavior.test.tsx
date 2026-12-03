import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import type { CSSProperties } from 'react';

import { setupDom } from '../test-utils/dom.mts';
import { OrcestrThemeProvider } from './ThemeProvider.js';

const restoreDom = setupDom();
const { cleanup, render } = await import('@testing-library/react');
const { Modal } = await import('../components/Modal/Modal.js');
const { Portal } = await import('../components/Portal/Portal.js');
const { OrcestrUiProvider } = await import('../provider/OrcestrUiProvider.js');

afterEach(cleanup);
after(restoreDom);

test('document theme follows the active provider and restores the original inline style', () => {
    const root = document.documentElement;
    root.setAttribute('data-oui-theme', 'original');
    root.style.setProperty('--oui-bg', '#123456', 'important');

    const first = render(<OrcestrThemeProvider mode="dark" style={{ '--oui-bg': '#111111' } as CSSProperties}>First</OrcestrThemeProvider>);
    const second = render(<OrcestrThemeProvider mode="light" style={{ '--oui-bg': '#eeeeee' } as CSSProperties}>Second</OrcestrThemeProvider>);

    try {
        first.rerender(<OrcestrThemeProvider mode="dark" style={{ '--oui-bg': '#222222' } as CSSProperties}>First</OrcestrThemeProvider>);
        assert.equal(root.style.getPropertyValue('--oui-bg'), '#eeeeee');
        first.unmount();
        assert.equal(root.getAttribute('data-oui-theme'), 'light');
        assert.equal(root.style.getPropertyValue('--oui-bg'), '#eeeeee');
        second.unmount();
        assert.equal(root.style.getPropertyValue('--oui-bg'), '#123456');
        assert.equal(root.style.getPropertyPriority('--oui-bg'), 'important');
        assert.equal(root.getAttribute('data-oui-theme'), 'original');
    } finally {
        first.unmount();
        second.unmount();
        root.style.removeProperty('--oui-bg');
        root.removeAttribute('data-oui-theme');
    }
});

test('removing the most recent provider restores the other provider with its latest values', () => {
    const root = document.documentElement;
    const first = render(<OrcestrThemeProvider mode="dark">First</OrcestrThemeProvider>);
    const second = render(<OrcestrThemeProvider mode="light">Second</OrcestrThemeProvider>);
    first.rerender(<OrcestrThemeProvider mode="dark" themeOverrides={{ colors: { bg: '#123456' } }}>First</OrcestrThemeProvider>);
    second.unmount();
    assert.equal(root.getAttribute('data-oui-theme'), 'dark');
    assert.equal(root.style.getPropertyValue('--oui-bg'), '#123456');
    first.unmount();
    assert.equal(root.getAttribute('data-oui-theme'), null);
    assert.equal(root.style.getPropertyValue('--oui-bg'), '');
});

test('a body modal uses its provider theme while an unrelated provider controls the document', () => {
    const light = render(
        <OrcestrUiProvider mode="light" portalContainer={null}
            themeOverrides={{ components: { modalBackground: '#aaccff' } }}>
            <Modal open onOpenChange={() => undefined} ariaLabel="Light editor">Editor</Modal>
        </OrcestrUiProvider>,
    );
    render(<OrcestrUiProvider mode="dark" themeOverrides={{ components: { modalBackground: '#112233' } }}>
        Dark application
    </OrcestrUiProvider>);

    const dialog = light.getByRole('dialog', { name: 'Light editor' });
    const scope = dialog.closest<HTMLElement>('[data-oui-portal-theme]');
    assert.ok(scope);
    assert.equal(scope.parentElement, document.body);
    assert.equal(scope.getAttribute('data-oui-theme'), 'light');
    assert.equal(scope.style.getPropertyValue('--oui-modal-bg'), '#aaccff');
    assert.equal(document.documentElement.style.getPropertyValue('--oui-modal-bg'), '#112233');
});

test('custom portal receives provider style overrides and keeps its DOM when the theme changes', (context) => {
    const container = document.body.appendChild(document.createElement('div'));
    context.after(() => container.remove());
    const fixture = (mode: 'light' | 'dark', override: string) => (
        <OrcestrUiProvider mode={mode} portalContainer={container}
            themeOverrides={{ components: { modalBackground: '#aaccff' } }}
            style={{ '--oui-modal-bg': override, position: 'fixed' } as CSSProperties}>
            <Portal><div data-testid="portaled">Content</div></Portal>
        </OrcestrUiProvider>
    );
    const view = render(fixture('light', '#eeeeff'));
    const content = view.getByTestId('portaled');
    const scope = content.parentElement!;
    assert.equal(scope.parentElement, container);
    assert.equal(scope.style.display, 'contents');
    assert.equal(scope.style.position, '');
    assert.equal(scope.style.getPropertyValue('--oui-modal-bg'), '#eeeeff');

    view.rerender(fixture('dark', '#224466'));
    assert.equal(view.getByTestId('portaled'), content);
    assert.equal(scope.getAttribute('data-oui-theme'), 'dark');
    assert.equal(scope.style.getPropertyValue('--oui-modal-bg'), '#224466');
});

test('the default portal stays a direct child of the provider overlay container', () => {
    const view = render(<OrcestrUiProvider>
        <Portal><div data-testid="default-portal">Content</div></Portal>
    </OrcestrUiProvider>);
    const content = view.getByTestId('default-portal');
    assert.ok(content.parentElement?.classList.contains('oui-overlay-root'));
    assert.equal(content.closest('[data-oui-portal-theme]'), null);
});
