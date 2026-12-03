import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { setupDom } from '../../test-utils/dom.mts';

const restoreDom = setupDom();
const { cleanup, fireEvent, render, screen } = await import('@testing-library/react');
const { userEvent } = await import('@testing-library/user-event');

afterEach(cleanup);
after(restoreDom);

const { Carousel } = await import('./Carousel.js');

test('supports arrow, dot and keyboard navigation for arbitrary slide content', async () => {
    const user = userEvent.setup();
    render(
        <Carousel aria-label="Demo carousel" testId="carousel">
            <article>First panel</article>
            <article>Second panel</article>
            <article>Third panel</article>
        </Carousel>,
    );

    const first = screen.getByTestId('carousel-slide-0');
    const second = screen.getByTestId('carousel-slide-1');
    assert.equal(first.getAttribute('aria-hidden'), 'false');
    assert.equal(second.getAttribute('aria-hidden'), 'true');

    await user.click(screen.getByRole('button', { name: 'Next slide' }));
    assert.equal(first.getAttribute('aria-hidden'), 'true');
    assert.equal(second.getAttribute('aria-hidden'), 'false');

    await user.click(screen.getByRole('button', { name: 'Go to slide 3 of 3' }));
    assert.equal(screen.getByTestId('carousel-slide-2').getAttribute('aria-hidden'), 'false');

    await user.click(screen.getByRole('region', { name: 'Demo carousel' }));
    await user.keyboard('{Home}');
    assert.equal(first.getAttribute('aria-hidden'), 'false');
});

test('can remove built-in arrows and dots', () => {
    render(
        <Carousel aria-label="Minimal carousel" arrows="never" showDots={false}>
            <div>One</div>
            <div>Two</div>
        </Carousel>,
    );

    assert.equal(screen.queryByRole('button'), null);
});

test('reordering keyed slides preserves their input state', async () => {
    const alpha = <input key="alpha" aria-label="Alpha" defaultValue="initial" />;
    const beta = <div key="beta">Beta</div>;
    const view = render(<Carousel value={0}>{[alpha, beta]}</Carousel>);
    const user = userEvent.setup();

    await user.type(screen.getByRole('textbox', { name: 'Alpha' }), ' draft');
    view.rerender(<Carousel value={1}>{[beta, alpha]}</Carousel>);

    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Alpha' });
    assert.equal(input.value, 'initial draft');
});

test('touch gestures ignore other pointers and respect cancellation of the tracked pointer', () => {
    render(
        <Carousel testId="carousel">
            <div>First</div>
            <div>Second</div>
        </Carousel>,
    );
    const carousel = screen.getByTestId('carousel');
    const primary = { pointerId: 1, pointerType: 'touch', isPrimary: true };
    const secondary = { pointerId: 2, pointerType: 'touch', isPrimary: false };
    const activeSlide = () => carousel.querySelector('.oui-carousel-slide[data-active]')?.textContent;

    fireEvent.pointerDown(carousel, { ...primary, clientX: 160 });
    fireEvent.pointerDown(carousel, { ...secondary, clientX: 45 });
    fireEvent.pointerUp(carousel, { ...primary, clientX: 160 });
    fireEvent.pointerUp(carousel, { ...secondary, clientX: 45 });
    assert.equal(activeSlide(), 'First');

    fireEvent.pointerDown(carousel, { ...primary, clientX: 160 });
    fireEvent.pointerDown(carousel, { ...secondary, clientX: 150 });
    fireEvent.pointerUp(carousel, { ...secondary, clientX: 65 });
    assert.equal(activeSlide(), 'First');
    fireEvent.pointerDown(carousel, { ...secondary, clientX: 150 });
    fireEvent.pointerCancel(carousel, secondary);
    fireEvent.pointerUp(carousel, { ...primary, clientX: 50 });
    assert.equal(activeSlide(), 'Second');

    fireEvent.pointerDown(carousel, { ...primary, clientX: 160 });
    fireEvent.pointerCancel(carousel, primary);
    fireEvent.pointerUp(carousel, { ...primary, clientX: 50 });
    assert.equal(activeSlide(), 'Second');
});
