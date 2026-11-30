import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const tabsSource = readFileSync(new URL('./Tabs.tsx', import.meta.url), 'utf8');
const selectionStyles = readFileSync(
    new URL('../../styles/_selection.sass', import.meta.url),
    'utf8',
);

test('Tabs keep stable trigger height with badges', () => {
    assert.match(tabsSource, /badge\?: ReactNode/);
    assert.match(tabsSource, /badge=\{item\.badge\}/);
    assert.match(tabsSource, /className=["']oui-tabs-trigger-badge["']/);
    assert.match(selectionStyles, /\.oui-tabs-trigger\s+position: relative[\s\S]*?height: 34px/);
    assert.match(selectionStyles, /\.oui-tabs-trigger\s+position: relative[\s\S]*?padding: 0 14px/);
    assert.match(
        selectionStyles,
        /\.oui-tabs-trigger-badge\s+display: inline-flex[\s\S]*?min-width: 16px[\s\S]*?height: 16px[\s\S]*?font-size: 10px/,
    );
});

test('Tabs fade the hover indicator when hovering the active tab', () => {
    assert.match(tabsSource, /hoveredValueRef\.current !== activeValueRef\.current/);
    assert.match(
        selectionStyles,
        /\.oui-tabs-active-indicator,[\s\S]*?\.oui-tabs-hover-indicator[\s\S]*?transition: left 460ms[\s\S]*?opacity 220ms ease/,
    );
    assert.match(selectionStyles, /\.oui-tabs-hover-indicator\s+z-index: 0[\s\S]*?opacity: 0/);
    assert.match(selectionStyles, /\.oui-tabs-hover-indicator\[data-visible="true"\]\s+opacity: 1/);
});

test('Tabs keep the hover layer through the selection slide and respect reduced motion', () => {
    assert.match(tabsSource, /data-selected=\{hoveredValue === activeValue \? 'true' : undefined\}/);
    assert.match(selectionStyles, /\.oui-tabs-hover-indicator\[data-selected="true"\],\s*\.oui-tabs-compound-hover-indicator\[data-selected="true"\]\s+transition-delay: 0ms, 0ms, 0ms, 0ms, 240ms/);
    assert.match(selectionStyles, /@media \(prefers-reduced-motion: reduce\)\s+\.oui-tabs-active-indicator,[\s\S]*?\.oui-tabs-compound-hover-indicator\s+transition: none/);
});

test('Tabs avoid state updates when measured rects did not change', () => {
    assert.match(tabsSource, /function stableTabRect/);
    assert.match(
        tabsSource,
        /current\.left === next\.left[\s\S]*?current\.height === next\.height/,
    );
    assert.match(tabsSource, /setActiveRect\(\(current\) => stableTabRect\(current, active\)\)/);
    assert.match(tabsSource, /hover \? stableTabRect\(current, hover\) : current/);
});

test('Tabs use shared pad hover tokens instead of private colors', () => {
    assert.match(
        selectionStyles,
        /\.oui-tabs-active-indicator\s+z-index: 0[\s\S]*?background: var\(--oui-border, var\(--oui-pad-hover-bg, var\(--oui-control-hover-bg\)\)\)/,
    );
    assert.match(
        selectionStyles,
        /\.oui-tabs-hover-indicator\s+z-index: 0[\s\S]*?background: var\(--oui-border, var\(--oui-pad-hover-bg, var\(--oui-control-hover-bg\)\)\)/,
    );
    assert.match(
        selectionStyles,
        /\.oui-tabs-compound-active-indicator\s+z-index: 0[\s\S]*?background: var\(--oui-border, var\(--oui-pad-hover-bg, var\(--oui-control-hover-bg\)\)\)/,
    );
    assert.match(
        selectionStyles,
        /\.oui-tabs-compound-hover-indicator\s+z-index: 0[\s\S]*?background: var\(--oui-border, var\(--oui-pad-hover-bg, var\(--oui-control-hover-bg\)\)\)/,
    );
    assert.doesNotMatch(selectionStyles, /--oui-gray/);
    assert.doesNotMatch(selectionStyles, /--oui-tabs-hover-indicator-bg/);
    assert.doesNotMatch(selectionStyles, /\.oui-segmented,\s*\.oui-tabs-list/);
    assert.doesNotMatch(selectionStyles, /\.oui-segmented-item,\s*\.oui-tabs-trigger/);
    assert.doesNotMatch(selectionStyles, /\.oui-tabs-trigger\[data-active="true"\]\s+font-weight/);
});

test('Tabs expose compound API for app-level document tabs', () => {
    assert.match(tabsSource, /function Root/);
    assert.match(tabsSource, /function List/);
    assert.match(tabsSource, /function Trigger/);
    assert.match(tabsSource, /function Content/);
    assert.match(tabsSource, /export const Tabs = Object\.assign\(ItemTabs, \{/);
    assert.match(tabsSource, /Root,\s*List,\s*Trigger,\s*Content,/);
    assert.match(selectionStyles, /\.oui-tabs-list-scroll/);
    assert.match(selectionStyles, /\.oui-tabs-count-badge/);
});

test('Tabs lists have no default padding and support an explicit right inset', () => {
    const items = selectionStyles.match(/^\.oui-tabs-list\r?\n((?:[ \t]+.*\r?\n)+)/m)?.[1];
    const compound = selectionStyles.match(/^\.oui-tabs-list-scroll\r?\n((?:[ \t]+.*\r?\n)+)/m)?.[1];
    assert.ok(items && compound);
    assert.doesNotMatch(items, /\bpadding\b/);
    assert.doesNotMatch(compound, /\bpadding(?:-left|-top|-bottom)?:/);
    assert.match(compound, /padding-right: var\(--oui-tabs-extra-padding-right, 0px\)/);
});

test('Tabs active icons use text accent active icon token', () => {
    assert.match(
        selectionStyles,
        /\.oui-tabs-trigger\[data-active="true"\] \.oui-tabs-trigger-icon\s+color: var\(--oui-primary-text\)/,
    );
});

test('Tabs optically align labels with centered block icons without clipping descenders', () => {
    assert.match(
        selectionStyles,
        /\.oui-tabs-trigger-icon\s+display: inline-flex[\s\S]*?justify-content: center[\s\S]*?flex: 0 0 auto/,
    );
    assert.match(selectionStyles, /\.oui-tabs-trigger-icon > svg\s+display: block/);
    assert.match(
        selectionStyles,
        /\.oui-tabs-trigger-label\s+display: inline-flex[\s\S]*?min-height: 1rem[\s\S]*?line-height: 1rem[\s\S]*?transform: translateY\(var\(--oui-tabs-label-optical-offset, -1px\)\)/,
    );
    assert.doesNotMatch(selectionStyles, /\.oui-tabs-trigger-label[\s\S]{0,240}?overflow: hidden/);
});

test('Tabs keep inactive panels mounted so Collapse can animate their height', () => {
    assert.doesNotMatch(tabsSource, /hidden=\{!open\}/);
    assert.match(tabsSource, /data-state=\{open \? 'open' : 'closed'\}/);
    assert.match(tabsSource, /aria-hidden=\{open \? undefined : true\}/);
    assert.match(tabsSource, /inert=\{open \? undefined : true\}/);
    assert.match(tabsSource, /<Collapse open=\{open\}>/);
});
