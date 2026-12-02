import { element, structureControls } from './structure-controls.js';

const playback = [['manual', 'Manual'], ['timed', 'Timed'], ['continuous', 'Continuous']];
const attribute = key => 'data-quill-carousel-' + key;
const has = (block, key) => !!block && Object.hasOwn(block.attributes, attribute(key));
const isCarousel = block => !!block && Object.hasOwn(block.attributes, 'data-quill-carousel');
const slide = index => element('div', 'Slide ' + index, [], { [attribute('slide')]: true });
const lane = () => element('div', '', [slide(1), slide(2), slide(3)], { [attribute('lane')]: true });

export default context => {
    const { container, editor, signal } = context;
    const field = (key, label, fallback, options) => ({
        key: 'carousel-' + key, label, ...options,
        read: block => block.attributes[attribute(key)] ?? fallback,
        apply: (block, value) => editor.setAttribute(attribute(key), value === '' ? null : value),
    });
    function number(key, label, fallback, min, max, visible) {
        const control = field(key, label, fallback, { type: 'number', min, max, visible });
        control.apply = (block, value) => {
            const amount = Number(value);
            if (!Number.isInteger(amount) || amount < min || amount > max) {
                throw new Error(`Enter a whole number from ${min} to ${max}.`);
            }
            editor.setAttribute(attribute(key), amount);
        };
        return control;
    }
    const isLane = block => has(block, 'lane') && !isCarousel(block);
    const usesTimed = block => isLane(block) && ['', 'timed'].includes(block.attributes[attribute('playback')] || '');
    const usesSpeed = block => isLane(block) && ['', 'continuous'].includes(block.attributes[attribute('playback')] || '');
    const structure = structureControls(context, 'Carousel settings', [
        {
            key: 'carousel-orientation', label: 'Orientation', visible: isCarousel,
            choices: [['horizontal', 'Horizontal rows'], ['vertical', 'Vertical columns']],
            read: block => block.attributes['data-quill-carousel'] || 'horizontal',
            apply: (block, value) => editor.setAttribute('data-quill-carousel', value),
        },
        field('playback', 'Default playback', 'manual', { choices: playback, visible: isCarousel }),
        {
            ...field('loop', 'Repeat content', false, { type: 'checkbox', visible: isCarousel }),
            read: block => block.attributes[attribute('loop')] === 'on',
            apply: (block, value) => editor.setAttribute(attribute('loop'), value ? 'on' : null),
        },
        {
            ...field('buttons', 'Previous and next buttons', true, { type: 'checkbox', visible: isCarousel }),
            read: block => block.attributes[attribute('buttons')] !== 'off',
            apply: (block, value) => editor.setAttribute(attribute('buttons'), value ? 'on' : 'off'),
        },
        field('playback', 'Playback', '', { key: 'carousel-lane-playback', choices: [['', 'Use carousel setting'], ...playback], visible: isLane }),
        field('loop', 'Repeat content', '', { key: 'carousel-lane-loop', choices: [['', 'Use carousel setting'], ['on', 'On'], ['off', 'Off']], visible: isLane }),
        field('direction', 'Autoplay direction', 'forward', { choices: [['forward', 'Forward'], ['reverse', 'Reverse']],
            visible: block => isLane(block) && block.attributes[attribute('playback')] !== 'manual' }),
        number('interval', 'Time per slide (seconds)', 4, 1, 60, usesTimed),
        number('speed', 'Speed (pixels per second)', 40, 5, 300, usesSpeed),
    ]);

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'editor-carousel-add';
    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-plus';
    icon.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = 'Add row';
    add.append(icon, label);
    add.addEventListener('click', () => {
        const block = editor.getSelectedBlock(), path = editor.selectedPath;
        try {
            const section = Number(path.split('.')[0]);
            if (isLane(block)) editor.state.insertBlocks(section, [slide(block.children.length + 1)], path);
            else {
                const tracks = block.children.findIndex(child => has(child, 'tracks'));
                if (tracks < 0) throw new Error('The carousel is missing its rows or columns.');
                editor.state.insertBlocks(section, [lane()], `${path}.${tracks}`);
            }
            editor.reportError(null);
        } catch (error) { editor.reportError(error); }
    }, { signal });
    container.append(add);
    return { update(block, change) {
        structure.update(block, change);
        if (!block) return;
        label.textContent = isLane(block) ? 'Add slide' : block.attributes['data-quill-carousel'] === 'vertical' ? 'Add column' : 'Add row';
    } };
};
