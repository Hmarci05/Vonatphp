<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendJson(405, ['hiba' => 'Csak POST kérés engedélyezett.']);
}

$input = readJsonBody();
$username = validateUsername($input['username'] ?? null);
$password = $input['password'] ?? '';

if ($username === null || !is_string($password) || $password === '') {
    sendJson(400, ['hiba' => 'Hibás felhasználónév vagy jelszó formátum.']);
}

$users = readDataFile('users.json', []);
$lowerKey = mb_strtolower($username);

if (!isset($users[$lowerKey]) || !password_verify($password, $users[$lowerKey]['password_hash'])) {
    sendJson(401, ['hiba' => 'Hibás diszpécsernév vagy jelszó.']);
}

$canonicalName = $users[$lowerKey]['username'];

session_regenerate_id(true);
$_SESSION['diszpecser'] = $canonicalName;
$_SESSION['belepett'] = true;

sendJson(200, [
    'uzenet' => 'Sikeres bejelentkezés.',
    'diszpecser' => escapeOutput($canonicalName)
]);