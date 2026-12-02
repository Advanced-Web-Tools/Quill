import { mountAttributes } from './attribute-controls.js';
import { mountMediaSource } from './media-source.js';
import { optionLabel } from './property-language.js';
import { segmentedControl } from './segmented-control.js';

const fitOptions = ['cover', 'contain', 'fill', 'none', 'scale-down'];

export default ({ container, editor, signal }) => {
    const row = document.createElement('div');
    row.className = 'editor-property-row editor-property-stacked editor-object-fit';
    row.dataset.control = 'object-fit';
    const caption = document.createElement('label');
    caption.textContent = 'Object fit';
    const apply = value => {
        try { editor.setStyle('object-fit', value); editor.reportError(null); }
        catch (error) { editor.reportError(error); }
    };
    const fit = segmentedControl('object-fit', fitOptions, apply, signal, caption.textContent);
    const input = fit?.input ?? document.createElement('select');
    if (fit) {
        fit.element.setAttribute('aria-label', caption.textContent);
    } else {
        // A cached segmented control may predate support for object-fit.
        input.dataset.style = 'object-fit';
        fitOptions.forEach(value => input.add(new Option(optionLabel('object-fit', value), value)));
        input.addEventListener('input', () => apply(input.value), { signal });
    }
    input.id = `${container.id}-object-fit`;
    caption.htmlFor = input.id;
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'editor-property-reset';
    reset.dataset.resetStyle = 'object-fit';
    reset.setAttribute('aria-label', 'Reset object fit');
    reset.innerHTML = '<i class="fa-solid fa-arrow-rotate-left" aria-hidden="true"></i>';
    reset.addEventListener('click', () => apply(''), { signal });
    row.append(caption, fit?.element ?? input, reset);
    container.append(row);

    const context = { container, editor, signal };
    const source = mountMediaSource(context, 'image');
    const attributes = mountAttributes(context, [['alt', 'Alternative text'], ['loading', 'Loading', ['lazy', 'eager']]]);
    return { update(block, change) {
        const assigned = editor.getStyleDeclarations().getPropertyValue('object-fit');
        const image = editor.canvas.getElement(editor.selectedPath);
        const computed = image && image.ownerDocument.defaultView.getComputedStyle(image).objectFit;
        const value = fitOptions.includes(assigned) ? assigned : computed || 'fill';
        if (fit) fit.set(value);
        else input.value = value;
        row.dataset.valueSource = assigned ? (editor.styleScope === 'base' ? 'assigned' : 'override') : 'inherited';
        source.update(block, change);
        attributes.update(block, change);
    } };
};
