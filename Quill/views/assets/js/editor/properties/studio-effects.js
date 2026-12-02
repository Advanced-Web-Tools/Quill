import { mountGroups } from './controls.js';

export default context => {
    const groups = [['Filters', [['filter', 'Filter'], ['backdrop-filter', 'Backdrop filter']], null, 'For example blur(8px), brightness(1.2), or a combination of filters.']];
    if (context.editor.getSelectedBlock().descriptor.name.toLowerCase() === 'img') {
        groups.push(['Image', [
            ['content', 'Image source'],
            ['object-fit', 'Object fit', ['cover', 'contain', 'fill', 'none', 'scale-down']],
            ['object-position', 'Image position'],
        ]]);
    }
    return mountGroups(context, groups);
};
