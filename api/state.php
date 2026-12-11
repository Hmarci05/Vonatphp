<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$dispatcher = requireAuth();
$userKey = mb_strtolower($dispatcher);
$states = readDataFile('states.json', []);
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    if (!isset($states[$userKey]) || !is_array($states[$userKey])) {
        sendJson(404, ['hiba' => 'Nincs szerveren mentett játékállás ehhez a fiókhoz.']);
    }

    $record = $states[$userKey];
    if (($record['owner'] ?? '') !== $dispatcher) {
        sendJson(403, ['hiba' => 'Nincs jogosultságod ehhez a mentéshez.']);
    }

    sendJson(200, [
        'uzenet' => 'Mentett játékállás betöltve.',
        'state' => $record['state']
    ]);
}

if ($method === 'POST') {
    $input = readJsonBody();
    $gameState = $input['state'] ?? null;

    if (!is_array($gameState) || empty($gameState['nodes']) || empty($gameState['edges'])) {
        sendJson(400, ['hiba' => 'Hiányos vagy sérült játékállás-adatok.']);
    }

    $level = (int)($gameState['level'] ?? 0);
    $timeElapsed = (float)($gameState['timeElapsed'] ?? -1);
    $errors = (int)($gameState['errors'] ?? -1);

    if (!in_array($level, [1, 2, 3], true) || $timeElapsed < 0 || $errors < 0) {
        sendJson(400, ['hiba' => 'Érvénytelen szimulációs paraméterek a mentésben.']);
    }

    $gameState['player'] = $dispatcher;

    $states[$userKey] = [
        'owner' => $dispatcher,
        'updated_at' => date('Y-m-d H:i:s'),
        'state' => $gameState
    ];

    writeDataFile('states.json', $states);

    sendJson(200, [
        'uzenet' => 'Játékállás sikeresen elmentve a szerverre.'
    ]);
}

sendJson(405, ['hiba' => 'Nem támogatott HTTP metódus.']);