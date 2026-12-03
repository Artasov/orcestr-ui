import type { CSSProperties } from 'react';

import type { OrcestrThemeMode } from './themeTypes.js';

type DocumentTheme = { mode: OrcestrThemeMode; style: CSSProperties };
type ThemeOwner = { theme?: DocumentTheme };
type OriginalVariable = { value: string; priority: string };
type DocumentThemes = {
    owners: Set<ThemeOwner>;
    originalMode: string | null;
    originalVariables: Map<string, OriginalVariable>;
};

const documentThemes = new WeakMap<HTMLElement, DocumentThemes>();

export function registerDocumentTheme(root: HTMLElement) {
    let themes = documentThemes.get(root);
    if (!themes) {
        themes = {
            owners: new Set(),
            originalMode: root.getAttribute('data-oui-theme'),
            originalVariables: new Map(),
        };
        documentThemes.set(root, themes);
    }

    const owner: ThemeOwner = {};
    const state = themes;
    state.owners.add(owner);

    return {
        update(theme: DocumentTheme) {
            owner.theme = theme;
            applyDocumentTheme(root, state);
        },
        unregister() {
            state.owners.delete(owner);
            applyDocumentTheme(root, state);
            if (state.owners.size === 0) documentThemes.delete(root);
        },
    };
}

function applyDocumentTheme(root: HTMLElement, { owners, originalMode, originalVariables }: DocumentThemes) {
    const active = Array.from(owners).reverse().find((owner) => owner.theme)?.theme;
    const applied = new Set<string>();

    for (const [name, value] of Object.entries(active?.style ?? {})) {
        if (!name.startsWith('--oui-') || value === undefined || value === null) continue;
        if (!originalVariables.has(name)) {
            originalVariables.set(name, {
                value: root.style.getPropertyValue(name),
                priority: root.style.getPropertyPriority(name),
            });
        }
        root.style.setProperty(name, String(value));
        applied.add(name);
    }

    for (const [name, { value, priority }] of originalVariables) {
        if (applied.has(name)) continue;
        if (value) root.style.setProperty(name, value, priority);
        else root.style.removeProperty(name);
        originalVariables.delete(name);
    }

    const mode = active?.mode ?? originalMode;
    if (mode === null) root.removeAttribute('data-oui-theme');
    else root.setAttribute('data-oui-theme', mode);
}
