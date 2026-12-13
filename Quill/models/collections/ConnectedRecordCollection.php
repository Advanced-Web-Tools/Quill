<?php

namespace Quill\models\collections;

use model\ModelCollection;
use object\ObjectCollection;
use Quill\models\ConnectedRecord;
use Quill\services\data\ConnectionQueryBuilder;

final class ConnectedRecordCollection extends ModelCollection
{
    public function __construct(string $table, string $sortColumn, string $direction = 'asc', ?int $show = 5, ?array $filters = null)
    {
        $this->obCollection = (new ObjectCollection())
            ->setStrictType(ConnectedRecord::class)
            ->setPropertyAccessor(ConnectedRecord::class . '::column')
            ->setKey($sortColumn)
            ->setOrder($direction);
        foreach ((new ConnectionQueryBuilder())->rows($table, $filters, $sortColumn, $direction, $show) as $row) {
            $model = new ConnectedRecord(source: $table);
            $model->fromArray($row);
            $this->obCollection->add($model);
        }
    }

    public function getModel(): string { return ConnectedRecord::class; }
}
