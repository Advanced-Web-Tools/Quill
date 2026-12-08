(() => {
    'use strict';
    class QuillEditorTree {
        constructor(root, state, sectionSelect, showError, registry = null) {
            const tree = root.querySelector('#editor-tree');
            const get = id => root.querySelector(`#${id}`);
            const collapsed = new Set();
            const closedSections = new Set();
            const abort = new AbortController();
            const buttons = new Map();
            let selectedButton = null;
            function label(block, path) {
                const hidden = Object.hasOwn(block.attributes, 'hidden') && block.attributes.hidden !== false && block.attributes.hidden !== null;
                const name = state.getBlockLabel(path, block);
                const title = name + (hidden ? ' (hidden)' : '');
                if (block._quill?.component) return title;
                const text = block.content.trim().replace(/\s+/g, ' ');
                return text && text !== name ? `${title} · ${text.slice(0, 45)}` : title;
            }

            function updateLabel(button, block, path) {
                if (!button) return;
                button.title = label(block, path);
                button.querySelector('.editor-tree-label').textContent = button.title;
            }

            function blockList(blocks, parentPath) {
                const list = document.createElement('ul');
                list.className = 'editor-tree-list';
                blocks.forEach((block, index) => list.append(blockItem(block, `${parentPath}.${index}`)));
                return list;
            }

            function blockItem(block, path) {
                const shared = !!block._quill?.component;
                const item = document.createElement('li');
                const row = document.createElement('div');
                row.className = 'editor-tree-row'; row.toggleAttribute('data-component', shared);
                row.draggable = true;
                row.addEventListener('dragstart', event => {
                    event.dataTransfer.setData('application/x-quill-block', path);
                    event.dataTransfer.effectAllowed = 'move';
                    state.select(path);
                });
                row.addEventListener('dragover', event => {
                    if (!event.dataTransfer.types.includes('application/x-quill-block')) return;
                    event.preventDefault();
                    const bounds = row.getBoundingClientRect();
                    const ratio = (event.clientY - bounds.top) / bounds.height;
                    const source = state.selectedPath;
                    if (source && (source === path || path.startsWith(`${source}.`))) {
                        row.dataset.drop = 'invalid'; event.dataTransfer.dropEffect = 'none'; return;
                    }
                    const leaf = shared || ['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr','script','style'].includes(block.descriptor.name.toLowerCase());
                    row.dataset.drop = ratio < .25 ? 'before' : (ratio > .75 ? 'after' : leaf ? (ratio < .5 ? 'before' : 'after') : 'inside');
                    event.dataTransfer.dropEffect = 'move';
                });
                row.addEventListener('dragleave', event => {
                    if (!row.contains(event.relatedTarget)) delete row.dataset.drop;
                });
                row.addEventListener('drop', event => {
                    event.preventDefault();
                    event.stopPropagation();
                    const position = row.dataset.drop;
                    delete row.dataset.drop;
                    try {
                        const source = event.dataTransfer.getData('application/x-quill-block');
                        if (source && position && position !== 'invalid') {
                            collapsed.clear();
                            state.moveBlock(source, path, position);
                        }
                    } catch (error) { showError(error); }
                });
                const disclosure = document.createElement(block.children.length && !shared ? 'button' : 'span');
                disclosure.className = 'editor-tree-toggle';
                if (block.children.length && !shared) {
                    disclosure.type = 'button';
                    disclosure.innerHTML = `<i class="fa-solid fa-chevron-${collapsed.has(path) ? 'right' : 'down'}" aria-hidden="true"></i>`;
                    disclosure.setAttribute('aria-label', `Toggle children of ${block.descriptor.name}`);
                    disclosure.setAttribute('aria-expanded', String(!collapsed.has(path)));
                    disclosure.addEventListener('click', () => {
                        if (collapsed.has(path)) collapsed.delete(path); else collapsed.add(path);
                        const expanded = !collapsed.has(path);
                        disclosure.setAttribute('aria-expanded', String(expanded));
                        disclosure.firstElementChild.className = `fa-solid fa-chevron-${expanded ? 'down' : 'right'}`;
                        item.lastElementChild.hidden = !expanded;
                    });
                    disclosure.dataset.togglePath = path;
                }
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'editor-tree-select';
                button.dataset.path = path;
                button.setAttribute('aria-current', String(state.selectedPath === path));
                button.title = label(block, path);
                buttons.set(path, button);
                const text = document.createElement('span');
                text.className = 'editor-tree-label';
                text.textContent = button.title;
                const icon = document.createElement('i');
                const registeredIcon = registry?.get(block._quill?.definition_key)?.icon;
                const tagIcons = { section: 'layer-group', div: 'square', p: 'paragraph', h1: 'heading', h2: 'heading', h3: 'heading', a: 'link', img: 'image', button: 'hand-pointer', hr: 'minus' };
                icon.className = shared ? 'fa-solid fa-cubes' : /^(?:fa-solid|fa-regular|fa-brands|fas|far|fab) fa-[a-z0-9-]+$/.test(registeredIcon || '') ? registeredIcon : `fa-solid fa-${tagIcons[block.descriptor.name] || 'cube'}`;
                icon.setAttribute('aria-hidden', 'true'); button.append(icon, text);
                button.addEventListener('click', () => state.select(path));
                row.append(disclosure, button);
                item.append(row);
                if (block.children.length && !shared) {
                    const children = blockList(block.children, path);
                    children.hidden = collapsed.has(path);
                    item.append(children);
                }
                return item;
            }

            function updateCount(hasSections) {
                get('editor-block-count').textContent = String(buttons.size);
                get('editor-empty-canvas').hidden = buttons.size !== 0 || !hasSections;
            }

            function renderTree() {
                const documentState = state.getDocument();
                const fragment = document.createDocumentFragment();
                buttons.clear();
                documentState.sections.forEach((section, sectionIndex) => {
                    const group = document.createElement('details');
                    group.className = 'editor-tree-section';
                    group.dataset.section = String(sectionIndex);
                    group.open = !closedSections.has(sectionIndex);
                    group.addEventListener('toggle', () => {
                        if (!group.isConnected) return;
                        if (group.open) closedSections.delete(sectionIndex); else closedSections.add(sectionIndex);
                    });
                    const summary = document.createElement('summary');
                    summary.textContent = section.name;
                    summary.addEventListener('click', () => { sectionSelect.value = String(sectionIndex); state.select(null); });
                    summary.addEventListener('dragover', event => {
                        if (!event.dataTransfer.types.includes('application/x-quill-block')) return;
                        event.preventDefault(); event.dataTransfer.dropEffect = 'move'; summary.dataset.drop = 'inside';
                    });
                    summary.addEventListener('dragleave', () => { delete summary.dataset.drop; });
                    summary.addEventListener('dragend', () => { delete summary.dataset.drop; });
                    summary.addEventListener('drop', event => {
                        event.preventDefault(); event.stopPropagation(); delete summary.dataset.drop;
                        const source = event.dataTransfer.getData('application/x-quill-block');
                        try { if (source) { collapsed.clear(); state.moveBlock(source, String(sectionIndex), 'inside'); } } catch (error) { showError(error); }
                    });
                    group.append(summary, blockList(section.blocks, String(sectionIndex)));
                    if (!section.blocks.length) {
                        const empty = document.createElement('p');
                        empty.className = 'editor-tree-empty';
                        empty.textContent = 'No blocks in this section.';
                        group.append(empty);
                    }
                    fragment.append(group);
                });
                tree.replaceChildren(fragment);
                updateCount(documentState.sections.length > 0);
            }

            function updateSelection() {
                const path = state.selectedPath;
                if (path !== null) {
                    const parts = path.split('.');
                    for (let length = 2; length < parts.length; length++) {
                        const ancestorPath = parts.slice(0, length).join('.');
                        collapsed.delete(ancestorPath);
                        const toggle = buttons.get(ancestorPath)?.previousElementSibling;
                        if (toggle?.matches('button[aria-expanded=false]')) {
                            toggle.firstElementChild.className = 'fa-solid fa-chevron-down';
                            toggle.setAttribute('aria-expanded', 'true');
                            toggle.closest('li').querySelector(':scope > ul').hidden = false;
                        }
                    }
                    sectionSelect.value = parts[0];
                    tree.querySelector(`[data-section="${parts[0]}"]`).open = true;
                }
                const next = buttons.get(path);
                if (selectedButton !== next) {
                    selectedButton?.setAttribute('aria-current', 'false');
                    next?.setAttribute('aria-current', 'true');
                    selectedButton = next;
                }
                root.querySelectorAll('[data-move]').forEach(button => { button.disabled = path === null || state.componentRoot(path) !== null; });
            }


            const refresh = () => { renderTree(); updateSelection(); };
            registry?.addEventListener('change', refresh, { signal: abort.signal });
            state.addEventListener('componentrefresh', refresh, { signal: abort.signal });
            state.addEventListener('change', event => {
                const { path, contentOnly, source, previousStyle, previousAttributes } = event.detail || {};
                if (previousStyle) return;
                const button = buttons.get(path);
                if (!button) {
                    if (!['animations', 'animationbindings', 'actions', 'page-settings'].includes(source)) refresh();
                    return;
                }

                const block = state.getBlock(path);
                if (contentOnly || previousAttributes) {
                    updateLabel(button, block, path);
                    if (previousAttributes && previousAttributes['data-quill-carousel'] !== block.attributes['data-quill-carousel']) {
                        block.children.forEach((tracks, index) => {
                            if (!Object.hasOwn(tracks.attributes, 'data-quill-carousel-tracks')) return;
                            const trackPath = `${path}.${index}`;
                            updateLabel(buttons.get(trackPath), tracks, trackPath);
                            tracks.children.forEach((lane, index) => {
                                const lanePath = `${trackPath}.${index}`;
                                updateLabel(buttons.get(lanePath), lane, lanePath);
                            });
                        });
                    }
                    return;
                }

                const item = button.closest('li');
                const focused = tree.contains(document.activeElement) ? document.activeElement : null;
                const focusPath = focused?.dataset.path || focused?.dataset.togglePath;
                for (const row of item.querySelectorAll('[data-path]')) buttons.delete(row.dataset.path);
                item.replaceWith(blockItem(block, path));
                updateCount(true);
                updateSelection();
                if (focusPath && !focused.isConnected) {
                    const replacement = buttons.get(focusPath) || buttons.get(path);
                    const toggle = replacement.previousElementSibling;
                    (focused.dataset.togglePath && toggle.matches('button') ? toggle : replacement).focus({ preventScroll: true });
                }
            }, { signal: abort.signal });
            state.addEventListener('selectionchange', updateSelection, { signal: abort.signal });
            root.querySelectorAll('[data-move]').forEach(button => {
                button.disabled = true;
                button.addEventListener('click', () => {
                    try { collapsed.clear(); state.moveSelected(button.dataset.move); showError(null); }
                    catch (error) { showError(error); }
                }, { signal: abort.signal });
            });
            this.destroy = () => abort.abort();
            refresh();
        }
    }
    window.QuillEditorTree = QuillEditorTree;
})();
