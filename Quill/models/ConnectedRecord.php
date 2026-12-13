<?php

namespace Quill\models;

/** Dynamically sourced AWT read model. No table-specific model is required. */
final class ConnectedRecord extends \model\Model
{
    public function getParam(string $column): mixed { return $this->{$column} ?? null; }

    public static function column(self $record, string $column): mixed { return $record->getParam($column); }
}
