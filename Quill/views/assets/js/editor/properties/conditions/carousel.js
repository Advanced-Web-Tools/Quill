export default block => Object.hasOwn(block.attributes, 'data-quill-carousel')
    || Object.hasOwn(block.attributes, 'data-quill-carousel-lane');
