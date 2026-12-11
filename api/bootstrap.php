<?php
declare(strict_types=1);

if (session_status() !== PHP_SESSION_ACTIVE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax'
    ]);
    session_start();
}

header('Content-Type: application/json; charset=utf-8');

const DATA_DIR = __DIR__ . '/../data';

function sendJson(int $statusCode, array $payload): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    try {
        $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        return is_array($data) ? $data : [];
    } catch (JsonException) {
        sendJson(400, ['hiba' => 'Érvénytelen JSON formátum.']);
    }
}

function ensureDataDir(): void
{
    if (!is_dir(DATA_DIR)) {
        mkdir(DATA_DIR, 0755, true);
    }
}

function readDataFile(string $filename, array $default = []): array
{
    ensureDataDir();
    $path = DATA_DIR . '/' . $filename;
    if (!file_exists($path)) {
        return $default;
    }
    $content = file_get_contents($path);
    if ($content === false || trim($content) === '') {
        return $default;
    }
    try {
        $decoded = json_decode($content, true, 512, JSON_THROW_ON_ERROR);
        return is_array($decoded) ? $decoded : $default;
    } catch (JsonException) {
        return $default;
    }
}

function writeDataFile(string $filename, array $data): void
{
    ensureDataDir();
    $path = DATA_DIR . '/' . $filename;
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    file_put_contents($path, $json, LOCK_EX);
}

function escapeOutput(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
}

function requireAuth(): string
{
    if (empty($_SESSION['belepett']) || empty($_SESSION['diszpecser']) || !is_string($_SESSION['diszpecser'])) {
        sendJson(401, ['hiba' => 'A művelethez bejelentkezés szükséges.']);
    }
    return $_SESSION['diszpecser'];
}

function validateUsername(mixed $raw): ?string
{
    if (!is_string($raw)) {
        return null;
    }
    $trimmed = trim($raw);
    if (mb_strlen($trimmed) < 3 || mb_strlen($trimmed) > 24) {
        return null;
    }
    if (!preg_match('/^[a-zA-Z0-9áéíóöőúüűÁÉÍÓÖŐÚÜŰ_-]+$/u', $trimmed)) {
        return null;
    }
    return $trimmed;
}