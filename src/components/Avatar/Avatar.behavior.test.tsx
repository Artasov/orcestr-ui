import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';
import { Avatar } from './Avatar.js';

const restoreDom = setupDom();
const { cleanup, fireEvent, render, screen } = await import('@testing-library/react');

afterEach(cleanup);
after(restoreDom);

test('a failed avatar image shows initials and each new source is attempted', () => {
    const view = render(<Avatar src="/first.png" fallback="NT" alt="Nika" />);
    const avatar = screen.getByRole('img', { name: 'Nika' });
    const first = avatar.querySelector('img');
    assert.ok(first);
    fireEvent.error(first);
    assert.equal(avatar.querySelector('img'), null);
    assert.equal(avatar.textContent, 'NT');

    view.rerender(<Avatar src="/second.png" fallback="NT" alt="Nika" />);
    assert.equal(avatar.querySelector('img')?.getAttribute('src'), '/second.png');
    view.rerender(<Avatar src="/first.png" fallback="NT" alt="Nika" />);
    assert.equal(avatar.querySelector('img')?.getAttribute('src'), '/first.png');
});
