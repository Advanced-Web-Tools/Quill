<?php

namespace Quill\services;

use database\creator\ColumnCreator as Column;
use database\creator\column\ColumnSQLBuilder;
use dbms\facade\DataBase;
use dbms\interfaces\ISourceManager;
use dbms\provider\sql\IPdoConnection;
use dbms\provider\sql\ISqlSchemaStatements;
use dbms\source\SourceRegistry;
use PDO;
use RuntimeException;

class Migration
{
    /** @var array<string, list<Column>> */
    private array $tables;

    public function __construct()
    {
        $this->tables = [
            'quill_page' => [
                $this->id(),
                Column::VARCHAR('name', '255'),
                Column::TEXT('description')->nullable(),

                Column::ENUM('status', ['draft', 'published'])
                    ->default('draft'),

                Column::ENUM('source_type', ['quill', 'urpc'])
                    ->default('quill'),

                Column::VARCHAR('source_key', '255')
                    ->nullable()
                    ->unique(),

                Column::JSON('page_json'),

                $this->adminId(),
                $this->createdAt(),
                $this->updatedAt(),
                $this->lockVersion(),
                $this->deletedAt(),
            ],

            'quill_page_template' => [
                $this->id(), Column::VARCHAR('name', '255'), Column::TEXT('description')->nullable(),
                Column::JSON('template_json'), $this->adminId(), $this->createdAt(),
                $this->updatedAt(), $this->lockVersion(), $this->deletedAt(),
            ],

            'quill_block' => [
                $this->id(),

                Column::VARCHAR('urpc_uid', '255')
                    ->nullable()
                    ->index(),

                Column::JSON('block_json'),

                $this->adminId(),
                $this->createdAt(),
                $this->updatedAt(),
                $this->lockVersion(),
                $this->deletedAt(),
            ],

            'quill_component' => [
                $this->id(),
                Column::VARCHAR('name', '255'),
                Column::TEXT('description')->nullable(),
                Column::JSON('component_json'),

                $this->adminId(),
                $this->createdAt(),
                $this->updatedAt(),
                $this->lockVersion(),
                $this->deletedAt(),
            ],

            'quill_color_palette' => [
                $this->id(), Column::VARCHAR('name', '255'), Column::JSON('palette_json'),
                $this->adminId(), $this->createdAt(), $this->updatedAt(),
                $this->lockVersion(), $this->deletedAt(),
            ],

            'quill_animation' => [
                $this->id(), Column::VARCHAR('name', '255'), Column::JSON('animation_json'),
                $this->adminId(), $this->createdAt(), $this->updatedAt(),
                $this->lockVersion(), $this->deletedAt(),
            ],

            'quill_dynamic_route' => [
                $this->id(),

                Column::VARCHAR('path', '512')->unique(),

                $this->reference(
                    'page_id',
                    'quill_page',
                    nullable: true
                ),

                $this->adminId(),
                $this->createdAt(),
                $this->updatedAt(),
            ],

            'quill_page_snapshot' => [
                $this->id(),

                $this->reference('page_id', 'quill_page'),

                Column::INT('revision')
                    ->unsigned(),

                Column::VARCHAR('name', '255'),
                Column::TEXT('description')->nullable(),

                Column::ENUM('source_type', ['quill', 'urpc'])
                    ->default('quill'),

                Column::VARCHAR('source_key', '255')->nullable(),

                Column::JSON('page_json'),

                $this->adminId(),
                $this->createdAt(),
            ],

            // Editor history is scoped to its owner; published snapshot manifests stay immutable.
            'quill_block_revision' => [
                $this->id(),
                $this->reference('page_id', 'quill_page', nullable: true),
                $this->reference('component_id', 'quill_component', nullable: true),
                Column::VARCHAR('block_uid', '255')->index(),
                Column::INT('revision')->unsigned(),
                Column::JSON('block_json'),
                $this->adminId(), $this->createdAt(),
            ],

            'quill_block_snapshot' => [
                $this->id(),

                $this->reference('block_id', 'quill_block'),

                Column::INT('revision')
                    ->unsigned(),

                Column::VARCHAR('urpc_uid', '255')->nullable(),
                Column::JSON('block_json'),

                $this->adminId(),
                $this->createdAt(),
            ],

            'quill_component_snapshot' => [
                $this->id(),

                $this->reference(
                    'component_id',
                    'quill_component'
                ),

                Column::INT('revision')
                    ->unsigned(),

                Column::VARCHAR('name', '255'),
                Column::TEXT('description')->nullable(),
                Column::JSON('component_json'),

                $this->adminId(),
                $this->createdAt(),
            ],

            'quill_page_snapshot_block' => [
                $this->id(),

                $this->reference(
                    'page_snapshot_id',
                    'quill_page_snapshot'
                ),

                $this->reference(
                    'block_id',
                    'quill_block'
                ),

                $this->reference(
                    'block_snapshot_id',
                    'quill_block_snapshot'
                ),
            ],

            'quill_page_snapshot_component' => [
                $this->id(),

                $this->reference(
                    'page_snapshot_id',
                    'quill_page_snapshot'
                ),

                $this->reference(
                    'component_id',
                    'quill_component'
                ),

                $this->reference(
                    'component_snapshot_id',
                    'quill_component_snapshot'
                ),
            ],

            'quill_component_snapshot_block' => [
                $this->id(),

                $this->reference(
                    'component_snapshot_id',
                    'quill_component_snapshot'
                ),

                $this->reference(
                    'block_id',
                    'quill_block'
                ),

                $this->reference(
                    'block_snapshot_id',
                    'quill_block_snapshot'
                ),
            ],

            'quill_component_snapshot_component' => [
                $this->id(),

                $this->reference(
                    'owner_snapshot_id',
                    'quill_component_snapshot'
                ),

                $this->reference(
                    'component_id',
                    'quill_component'
                ),

                $this->reference(
                    'referenced_snapshot_id',
                    'quill_component_snapshot'
                ),
            ],
        ];
    }

    public function run(int $creatorId = 0): void
    {
        $database = new DataBase();
        $schema = $database->schema();
        $connection = $database->connection();
        if (!$schema instanceof ISourceManager || !$schema instanceof ISqlSchemaStatements
            || !$schema->supportsSqlSchemaStatements() || !$connection instanceof IPdoConnection
            || ($pdo = $connection->pdo()) === null) {
            throw new RuntimeException('Quill migrations require a SQL schema provider.');
        }
        $registry = new SourceRegistry($database);
        $driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        $compiler = new ColumnSQLBuilder($driver);

        foreach ($this->tables as $table => $columns) {
            if (!$schema->sourceExists($table)) {
                $definitions = array_map(static fn(Column $column) => $column->build(), $columns);
                $clauses = [];
                $references = [];
                $indexes = [];
                foreach ($definitions as $definition) {
                    $clauses[] = $compiler->buildColumnSQL($definition);
                    $reference = $compiler->buildForeignKeySQL($definition);
                    if ($reference !== null) {
                        $references[] = $reference;
                    }
                    $index = $compiler->buildIndexSQL($table, $definition);
                    if ($index !== null) {
                        $indexes[] = $index;
                    }
                }
                $name = $this->identifier($table, $driver);
                $options = $driver === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci' : '';
                $schema->executeSqlSchemaStatements(["CREATE TABLE $name (" . implode(', ', [...$clauses, ...$references]) . ")$options", ...$indexes]);
                try {
                    $registry->registerSource($table, $creatorId, array_column($definitions, 'type', 'name'));
                } catch (\Throwable $error) {
                    $schema->drop($table);
                    throw $error;
                }
                continue;
            }

            foreach ($columns as $column) {
                $this->ensureColumn($schema, $registry, $compiler, $driver, $table, $column);
            }
        }

        /*
         * Dodaju se nakon snapshot tabela jer postoji kružna veza:
         *
         * page -> published snapshot -> page
         * component -> published snapshot -> component
         */
        $this->ensureColumn(
            $schema, $registry, $compiler, $driver,
            'quill_page',
            $this->reference(
                'published_snapshot_id',
                'quill_page_snapshot',
                nullable: true
            )
        );

        $this->ensureColumn(
            $schema, $registry, $compiler, $driver,
            'quill_component',
            $this->reference(
                'published_snapshot_id',
                'quill_component_snapshot',
                nullable: true
            )
        );
    }

    private function ensureColumn(
        ISourceManager&ISqlSchemaStatements $schema,
        SourceRegistry $registry,
        ColumnSQLBuilder $compiler,
        string $driver,
        string $table,
        Column $column,
    ): void {
        $definition = $column->build();
        if ($schema->fieldExists($table, $definition->name)) {
            return;
        }

        $alter = 'ALTER TABLE ' . $this->identifier($table, $driver);
        $field = $compiler->buildColumnSQL($definition);
        $reference = $compiler->buildForeignKeySQL($definition);
        $index = $compiler->buildIndexSQL($table, $definition);
        if ($driver === 'sqlite' && $reference !== null) {
            $field .= ' ' . strstr($reference, 'REFERENCES');
            $reference = null;
        }
        $statements = ["$alter ADD COLUMN $field"];
        if ($reference !== null) {
            $statements[] = "$alter ADD $reference";
        }
        if ($index !== null) {
            $statements[] = $index;
        }
        $schema->executeSqlSchemaStatements($statements);
        $tableId = $registry->getTableId($table);
        if ($tableId !== null && !$registry->columnExists($table, $definition->name)) {
            $registry->registerColumn($tableId, $definition->name, $definition->type);
        }
    }

    private function identifier(string $name, string $driver): string
    {
        $quote = $driver === 'pgsql' ? '"' : '`';
        return $quote . str_replace($quote, $quote . $quote, $name) . $quote;
    }

    private function id(): Column
    {
        return Column::BIGINT('id')
            ->unsigned()
            ->primary()
            ->autoIncrement();
    }

    private function reference(
        string $name,
        string $table,
        bool $nullable = false
    ): Column {
        $column = Column::BIGINT($name)
            ->unsigned()
            ->index()
            ->foreignKey(
                $table,
                'id',
                onDelete: 'RESTRICT',
                onUpdate: 'RESTRICT'
            );

        if ($nullable) {
            $column->nullable();
        }

        return $column;
    }

    private function adminId(): Column
    {
        /*
         * Bez FK: ne pretpostavljamo naziv i tip ID kolone
         * postojećeg admin sistema.
         */
        return Column::BIGINT('admin_id')
            ->unsigned()
            ->index();
    }

    private function createdAt(): Column
    {
        return Column::DATETIME('created_at')
            ->default('CURRENT_TIMESTAMP');
    }

    private function updatedAt(): Column
    {
        // Aplikacija ažurira ovo polje pri izmeni.
        return Column::DATETIME('updated_at')
            ->default('CURRENT_TIMESTAMP');
    }

    private function lockVersion(): Column
    {
        return Column::INT('lock_version')
            ->unsigned()
            ->default('1');
    }

    private function deletedAt(): Column
    {
        return Column::DATETIME('deleted_at')
            ->nullable();
    }
}