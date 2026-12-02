<?php
namespace Quill\services\editor;
use Quill\services\conversion\quillToUrpc\{QuillContentSource,AnimationContentSource};
use Quill\services\conversion\shared\ConversionException;
use Quill\services\rendering\PublishedComponentContentSource;
use Quill\models\QuillPage;

/** Unique conversion scope for a provider component; no working component data is read. */
final class ExternalComponentContentSource implements QuillContentSource, AnimationContentSource
{
    public function __construct(private string $key, private \stdClass $document, private array $blocks, private ?QuillPage $owner=null) {}
    public function getScopeKey(): string { return 'external/component/'.$this->key; }
    public function getDocument(string $path): string { return json_encode($this->document,JSON_THROW_ON_ERROR); }
    public function getBlock(int $blockId,string $path): string {return json_encode($this->blocks[$blockId]??throw new \OutOfBoundsException('External component block is unavailable.'),JSON_THROW_ON_ERROR);}
    public function getComponent(int $componentId, string $path): QuillContentSource
    {
        if ($this->owner !== null) {
            $component = PublishedComponentContentSource::latest($componentId, $this->owner, $path);
            if ($component !== null) return $component;
        }
        throw ConversionException::at($path, "Shared component {$componentId} needs a published version before it can be used in a published external component.");
    }
    public function getAnimationDefinition(int $animationId): ?\stdClass {return (new \Quill\services\animations\AnimationLibrary($this->owner))->definition($animationId);}
}
