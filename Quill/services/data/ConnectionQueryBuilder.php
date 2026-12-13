<?php

namespace Quill\services\data;

use dbms\facade\DataBase;
use dbms\provider\sql\IPdoConnection;
use PDO;

/** SQL comparisons for configured data connections use the PDO handle owned by DBMS. */
final class ConnectionQueryBuilder
{
    public function __construct(private readonly DataBase $database = new DataBase()) {}

    public function rows(string $table, ?array $filters, ?string $sort = null, string $direction = 'asc', ?int $limit = null): array
    {
        $connection = $this->database->connection();
        if (!$connection instanceof IPdoConnection || ($pdo = $connection->pdo()) === null) {
            throw new \LogicException('Connected records require a SQL provider.');
        }
        $this->quote = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? '`' : '"';
        $sql = 'SELECT * FROM ' . $this->identifier($table);
        $bindings = [];
        if ($filters !== null) {
            $sql .= ' WHERE ' . $this->group($filters, $bindings);
        }
        if ($sort !== null) {
            $sql .= ' ORDER BY ' . $this->identifier($sort) . ($direction === 'desc' ? ' DESC' : ' ASC');
        }
        if ($limit !== null) {
            $sql .= ' LIMIT ' . max(0, $limit);
        }
        $statement = $pdo->prepare($sql);
        foreach ($bindings as $name => $value) {
            $statement->bindValue($name, $value, match (true) {
                is_int($value) => PDO::PARAM_INT,
                is_bool($value) => PDO::PARAM_BOOL,
                $value === null => PDO::PARAM_NULL,
                default => PDO::PARAM_STR,
            });
        }
        $statement->execute();
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }

    private string $quote;

    private function identifier(string $name): string
    {
        return $this->quote . str_replace($this->quote, $this->quote . $this->quote, $name) . $this->quote;
    }

    private function group(array $group, array &$bindings): string
    {
        $parts = [];
        foreach ($group['conditions'] as $condition) $parts[] = isset($condition['conditions']) ? $this->group($condition, $bindings) : $this->condition($condition, $bindings);
        // Empty groups apply no restriction, including an empty Any group while editing.
        return $parts === [] ? '(1 = 1)' : '(' . implode($group['match'] === 'all' ? ' AND ' : ' OR ', $parts) . ')';
    }

    private function condition(array $condition, array &$bindings): string
    {
        $column = $this->identifier($condition['column']);
        $operator = $condition['operator'];
        $value = $condition['value'] ?? null;
        if ($operator === 'is_null' || $operator === 'not_null' || ($value === null && in_array($operator, ['eq', 'ne'], true))) {
            return $column . (in_array($operator, ['ne', 'not_null'], true) ? ' IS NOT NULL' : ' IS NULL');
        }
        if (in_array($operator, ['eq', 'ne'], true)) {
            return $column . ($operator === 'eq' ? ' = ' : ' <> ') . $this->bind($value, $bindings);
        }
        if (in_array($operator, ['contains', 'not_contains', 'starts_with', 'ends_with'], true)) {
            $escaped = strtr((string) $value, ['!' => '!!', '%' => '!%', '_' => '!_']);
            $pattern = ($operator === 'starts_with' ? '' : '%') . $escaped . ($operator === 'ends_with' ? '' : '%');
            return $column . ($operator === 'not_contains' ? ' NOT LIKE ' : ' LIKE ')
                . $this->bind($pattern, $bindings) . " ESCAPE '!'";
        }
        if ($operator === 'is_empty') return '(' . $column . " IS NULL OR " . $column . " = '')";
        if ($operator === 'not_empty') return '(' . $column . " IS NOT NULL AND " . $column . " != '')";
        if (in_array($operator, ['in','not_in'], true)) {
            $names = [];
            foreach ($value as $item) $names[] = $this->bind($item, $bindings);
            return '(' . $column . ($operator === 'not_in' ? ' NOT IN (' : ' IN (') . implode(', ', $names) . '))';
        }
        if ($operator === 'between') return '(' . $column . ' BETWEEN ' . $this->bind($value[0], $bindings) . ' AND ' . $this->bind($value[1], $bindings) . ')';
        $sqlOperator = ['gt'=>'>','gte'=>'>=','lt'=>'<','lte'=>'<='][$operator] ?? throw new \InvalidArgumentException('Unsupported filter comparison.');
        return '(' . $column . ' ' . $sqlOperator . ' ' . $this->bind($value, $bindings) . ')';
    }

    private function bind(mixed $value, array &$bindings): string
    {
        $name = ':quill_filter_' . count($bindings); $bindings[$name] = $value; return $name;
    }
}
