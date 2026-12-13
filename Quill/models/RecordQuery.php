<?php

namespace Quill\models;

use dbms\facade\DataBase;
use dbms\interfaces\IFilter;
use dbms\interfaces\ISourceQuery;

final class RecordQuery
{
    private ISourceQuery $query;
    private ?IFilter $filter = null;

    public function __construct(
        private readonly DataBase $database,
        string $source,
        private readonly ?QuillModel $prototype = null,
    ) {
        $this->query = $database->source($source);
    }

    public function select(array $fields): self
    {
        $this->query = $this->query->select($fields);
        return $this;
    }

    public function where(array $values): self
    {
        $filters = $this->database->connection()->filters();
        foreach ($values as $field => $value) {
            $condition = $value === null ? $filters::isNull($field) : $filters::eq($field, $value);
            $this->filter = $this->filter === null ? $condition : $filters::allOf($this->filter, $condition);
        }
        if ($this->filter !== null) {
            $this->query = $this->query->where($this->filter);
        }
        return $this;
    }

    public function orderBy(string $field, string $direction = 'ASC'): self
    {
        $this->query = strtoupper($direction) === 'DESC'
            ? $this->query->orderByDescending($field)
            : $this->query->orderByAscending($field);
        return $this;
    }

    public function get(?int $limit = null, ?int $offset = null): array
    {
        return ($limit === null ? $this->query : $this->query->limit($limit, $offset ?? 0))->get();
    }

    public function first(): ?array
    {
        return $this->query->first();
    }

    public function getModels(?int $limit = null, ?int $offset = null): array
    {
        $prototype = $this->prototype ?? throw new \LogicException('A record model is required.');
        return array_map($prototype->modelFromRow(...), $this->get($limit, $offset));
    }

    public function firstModel(): ?QuillModel
    {
        return $this->getModels(1)[0] ?? null;
    }

    public function update(array $values): bool
    {
        return $this->database->updateMatching($this->query, $values);
    }

    public function delete(): bool
    {
        return $this->database->deleteMatching($this->query);
    }
}
