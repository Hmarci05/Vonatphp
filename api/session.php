<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    sendJson(405, ['hiba' => 'Csak GET kérés engedélyezett.']);
}

$loggedIn = !empty($_SESSION['belepett']) && !empty($_SESSION['diszpecser']) && is_string($_SESSION['diszpecser']);

if ($loggedIn) {
    sendJson(200, [
        'belepett' => true,
        'diszpecser' => escapeOutput($_SESSION['diszpecser'])
    ]);
}

sendJson(200, [
    'belepett' => false,
    'diszpecser' => null
]);