<?php

namespace Quill\models;

use dbms\facade\DataBase;
use model\interfaces\IModel;
use model\Model;

abstract class QuillModel extends Model
{
    public function newQuery(): RecordQuery
    {
        return new RecordQuery($this->db, $this->source, $this);
    }

    public function table(string $source): RecordQuery
    {
        return new RecordQuery($this->db, $source);
    }

    public function useConnectionFrom(self|DataBase $source): static
    {
        return $this->useDatabase($source instanceof self ? $source->db : $source);
    }

    public function modelFromRow(array $row): static
    {
        $model = new static(source: $this->source, database: $this->db);
        $model->fromArray($row);
        $model->setSelectorValue($row[$model->selectorField] ?? null);
        return $model;
    }

    public function selectByID(int|string|null $id): void
    {
        $row = $id === null ? null : $this->db->source($this->source)->whereEquals('id', $id)->first();
        $this->dynamicProperties = [];
        if ($row !== null) {
            $this->fromArray($row);
        }
        $this->setSelectorValue($row['id'] ?? null);
    }

    public function getKey(): ?int
    {
        return $this->selectorValue === null ? null : (int) $this->selectorValue;
    }

    public function getParam(string $field): mixed
    {
        return $this->{$field} ?? null;
    }

    public function deleteModel(): bool
    {
        $id = $this->getKey();
        if ($id === null) {
            return false;
        }

        $query = $this->db->source($this->source)->whereEquals('id', $id);
        if (!$this->db->deleteMatching($query)) {
            return false;
        }
        $this->setSelectorValue(null);
        return true;
    }

    public function transaction(callable $work): mixed
    {
        return $this->db->transaction($work);
    }

    public function fromArray(array $data): IModel
    {
        foreach ($this->attributeCasts() as $field => $cast) {
            if (isset($data[$field])) {
                settype($data[$field], $cast);
            }
        }
        return parent::fromArray($data);
    }

    protected function persistenceAttributes(): array
    {
        return array_intersect_key(parent::persistenceAttributes(), array_fill_keys($this->writableAttributes(), true));
    }

    protected function attributeCasts(): array { return []; }

    abstract protected function writableAttributes(): ?array;

    protected function related(string $class, string $column): ?Model
    {
        $id = $this->getParam($column);
        if ($id === null) {
            return null;
        }
        $model = new $class($id, database: $this->db);
        return $model->selectorValue === null ? null : $model;
    }

    /** JSON stays a string in persistence, preserving empty objects as {}. */
    protected function decodeDocument(string $column): \stdClass
    {
        $value = $this->getParam($column);
        $document = json_decode((string) $value, false, 512, JSON_THROW_ON_ERROR);
        if (!$document instanceof \stdClass) {
            throw new \UnexpectedValueException($column . ' must contain a JSON object.');
        }
        return $document;
    }

    protected function encodeDocument(string $column, \stdClass $document): void
    {
        $this->{$column} = json_encode($document, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }
}
