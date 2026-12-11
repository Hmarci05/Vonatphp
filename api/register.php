<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendJson(405, ['hiba' => 'Csak POST kérés engedélyezett.']);
}

$input = readJsonBody();
$username = validateUsername($input['username'] ?? null);
$password = $input['password'] ?? '';

if ($username === null) {
    sendJson(400, ['hiba' => 'A diszpécsernév 3–24 karakter hosszú lehet (betűk, számok, _ és -).']);
}

if (!is_string($password) || mb_strlen($password) < 6 || mb_strlen($password) > 128) {
    sendJson(400, ['hiba' => 'A jelszónak legalább 6 karakter hosszúnak kell lennie.']);
}

$users = readDataFile('users.json', []);
$lowerKey = mb_strtolower($username);

if (isset($users[$lowerKey])) {
    sendJson(409, ['hiba' => 'Ez a diszpécsernév már foglalt.']);
}

$users[$lowerKey] = [
    'username' => $username,
    'password_hash' => password_hash($password, PASSWORD_DEFAULT),
    'created_at' => date('Y-m-d H:i:s')
];

writeDataFile('users.json', $users);

session_regenerate_id(true);
$_SESSION['diszpecser'] = $username;
$_SESSION['belepett'] = true;

sendJson(201, [
    'uzenet' => 'Sikeres regisztráció és belépés.',
    'diszpecser' => escapeOutput($username)
]);