const filters = [
    ['blur', 'Blur', 0, 40, 0.1, 'px', 0],
    ['brightness', 'Brightness', 0, 200, 1, '%', 100],
    ['contrast', 'Contrast', 0, 200, 1, '%', 100],
    ['grayscale', 'Grayscale', 0, 100, 1, '%', 0],
    ['hue-rotate', 'Hue rotate', 0, 360, 1, 'deg', 0],
    ['invert', 'Invert', 0, 100, 1, '%', 0],
    ['opacity', 'Opacity', 0, 100, 1, '%', 100],
    ['saturate', 'Saturate', 0, 200, 1, '%', 100],
    ['sepia', 'Sepia', 0, 100, 1, '%', 0],
];

export function filterControl(property, label, apply, signal) {
    const element = document.createElement('div'); element.className = 'editor-filter-control';
    const select = document.createElement('select'); select.setAttribute('aria-label', label);
    select.dataset.style = property;
    select.add(new Option('Default', ''));
    filters.forEach(([name, title]) => select.add(new Option(title, name)));
    select.add(new Option('Custom filter…', 'custom'));

    const range = document.createElement('input'); range.type = 'range'; range.className = 'editor-filter-range';
    range.setAttribute('aria-label', `${label} amount`);
    const output = document.createElement('output'); output.className = 'editor-filter-value';
    const custom = document.createElement('input'); custom.type = 'text'; custom.className = 'editor-filter-custom';
    custom.placeholder = 'e.g. blur(8px) brightness(1.2)'; custom.setAttribute('aria-label', `${label} value`);
    const config = () => filters.find(([name]) => name === select.value);
    const setRange = value => {
        const [, , min, max, step, unit, initial] = config();
        const match = String(value).match(/^(-?(?:\d+\.?\d*|\.\d+))\s*(px|%|deg)?$/i);
        const number = match ? Number(match[1]) : initial;
        range.min = String(min); range.max = String(max); range.step = String(step);
        range.value = String(Math.max(min, Math.min(max, number)));
        output.value = `${range.value}${unit}`;
        range.setAttribute('aria-valuetext', output.value);
    };
    const update = () => {
        const setting = config();
        if (select.value === 'custom') {
            custom.hidden = false; range.hidden = true; output.hidden = true;
            if (custom.value.trim()) apply(custom.value.trim());
        } else if (setting) {
            custom.hidden = true; range.hidden = false; output.hidden = false;
            setRange(range.value);
            apply(`${setting[0]}(${range.value}${setting[5]})`);
        } else {
            custom.hidden = true; range.hidden = true; output.hidden = true;
            apply('');
        }
    };
    select.addEventListener('change', () => {
        const setting = config();
        if (setting) setRange(String(setting[6]));
        if (select.value === 'custom') custom.value = '';
        update();
    }, { signal });
    range.addEventListener('input', () => {
        output.value = `${range.value}${config()[5]}`;
        range.setAttribute('aria-valuetext', output.value);
        apply(`${select.value}(${range.value}${config()[5]})`);
    }, { signal });
    custom.addEventListener('input', () => { if (custom.value.trim()) apply(custom.value.trim()); }, { signal });
    element.append(select, range, output, custom);

    return {
        element, input: select,
        set(value, force = false) {
            if (!force && element.contains(document.activeElement)) return;
            const raw = String(value || '').trim();
            const match = raw.match(/^([a-z-]+)\((.*)\)$/i);
            const setting = match && filters.find(([name]) => name === match[1].toLowerCase());
            if (!raw || raw === 'none') {
                select.value = ''; custom.value = '';
            } else if (setting) {
                select.value = setting[0]; setRange(match[2]); custom.value = '';
            } else {
                select.value = 'custom'; custom.value = raw;
            }
            custom.hidden = select.value !== 'custom';
            range.hidden = !setting;
            output.hidden = !setting;
        },
        reset() { select.value = ''; custom.value = ''; update(); },
    };
}
