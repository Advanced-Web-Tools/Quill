<?php

namespace Quill\services\data;

use dbms\facade\DataBase;
use dbms\source\SourceRegistry;

/** Framework-registered tables and columns only; never returns row data. */
final class DataSourceCatalog
{
    private ?array $sources = null;
    public function __construct(private ?DataBase $database = null) {}

    public function all(): array
    {
        if ($this->sources !== null) return $this->sources;
        $database = $this->database ?? new DataBase();
        $sources = [];
        $tables = SourceRegistry::TABLES;
        $columns = SourceRegistry::COLUMNS;
        $rows = $database->source($tables)->with($columns, 'table_id', "$tables.id")
            ->select(['name' => "$tables.name", 'column_name' => "$columns.column_name"])->get();
        foreach ($rows as $row) {
            $name = $row['name'] ?? null;
            $column = $row['column_name'] ?? null;
            if (!is_string($name) || !is_string($column)) continue;
            $sources[$name] ??= ['name' => $name, 'columns' => []];
            if (!in_array($column, $sources[$name]['columns'], true)) $sources[$name]['columns'][] = $column;
        }
        ksort($sources, SORT_NATURAL | SORT_FLAG_CASE);
        return $this->sources = array_values($sources);
    }

    public function columns(string $table): array
    {
        foreach ($this->all() as $source) if ($source['name'] === $table) return $source['columns'];
        return [];
    }
}
