<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'];
$board = readDataFile('scoreboard.json', ['1' => [], '2' => [], '3' => []]);

if ($method === 'GET') {
    $level = isset($_GET['level']) ? (string)$_GET['level'] : '1';
    if (!in_array($level, ['1', '2', '3'], true)) {
        sendJson(400, ['hiba' => 'Érvénytelen pályaszám.']);
    }

    $list = $board[$level] ?? [];
    $sanitized = array_map(static fn(array $row): array => [
        'name' => escapeOutput((string)($row['name'] ?? 'Ismeretlen')),
        'time' => max(0, (int)($row['time'] ?? 0)),
        'errors' => max(0, (int)($row['errors'] ?? 0)),
        'date' => escapeOutput((string)($row['date'] ?? ''))
    ], $list);

    sendJson(200, [
        'level' => (int)$level,
        'results' => $sanitized
    ]);
}

if ($method === 'POST') {
    $dispatcher = requireAuth();
    $input = readJsonBody();

    $level = (string)($input['level'] ?? '');
    $time = $input['time'] ?? null;
    $errors = $input['errors'] ?? null;

    if (!in_array($level, ['1', '2', '3'], true)) {
        sendJson(400, ['hiba' => 'Érvénytelen pálya azonosító.']);
    }
    if (!is_int($time) || $time < 0 || $time > 86400) {
        sendJson(400, ['hiba' => 'Érvénytelen időeredmény.']);
    }
    if (!is_int($errors) || $errors < 0 || $errors > 100) {
        sendJson(400, ['hiba' => 'Érvénytelen hibaszám.']);
    }

    $list = $board[$level] ?? [];
    $list[] = [
        'name' => $dispatcher,
        'time' => $time,
        'errors' => $errors,
        'date' => date('Y. m. d.')
    ];

    usort($list, static function (array $a, array $b): int {
        if ($a['errors'] !== $b['errors']) {
            return $a['errors'] <=> $b['errors'];
        }
        return $a['time'] <=> $b['time'];
    });

    $board[$level] = array_slice($list, 0, 10);
    writeDataFile('scoreboard.json', $board);

    sendJson(201, [
        'uzenet' => 'Eredmény rögzítve a ranglistán.',
        'results' => $board[$level]
    ]);
}

sendJson(405, ['hiba' => 'Nem támogatott HTTP metódus.']);