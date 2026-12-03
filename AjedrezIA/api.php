<?php
// Guardar como: C:\xampp\htdocs\jaquemate_ai\api.php

// CORS: solo localhost / 127.0.0.1 (y 'null' cuando se abre index.html como archivo local)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#', $origin) || $origin === 'null') {
  header("Access-Control-Allow-Origin: $origin");
  header("Vary: Origin");
}
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

function respond($data, $code = 200) {
  http_response_code($code);
  echo json_encode($data);
  exit;
}

try {
  $pdo = new PDO("mysql:host=localhost;dbname=jaquemate_ai;charset=utf8mb4", "root", "", [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
  ]);
} catch (PDOException $e) {
  respond(["ok" => false, "msg" => "No se pudo conectar a la base de datos"], 500);
}

$action = $_GET['action'] ?? '';
$body = json_decode(file_get_contents("php://input"), true) ?? [];

function validUser($u) { return is_string($u) && preg_match('/^[a-z0-9_]{3,20}$/', $u); }

try {
  if ($action === 'ping') {
    respond(["ok" => true, "db" => "MySQL XAMPP Conectado"]);

  } elseif ($action === 'register') {
    $user = $body['username'] ?? '';
    $pass = $body['password'] ?? '';
    if (!validUser($user) || !is_string($pass) || strlen($pass) < 4) {
      respond(["ok" => false, "msg" => "Datos de registro inválidos"], 400);
    }
    $stmt = $pdo->prepare("INSERT IGNORE INTO usuarios (username, password_hash) VALUES (?, ?)");
    $stmt->execute([$user, password_hash($pass, PASSWORD_DEFAULT)]);
    respond(["ok" => true]);

  } elseif ($action === 'login') {
    $stmt = $pdo->prepare("SELECT username, password_hash, partidas_jugadas, victorias, derrotas FROM usuarios WHERE username = ?");
    $stmt->execute([$body['username'] ?? '']);
    $u = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($u && password_verify($body['password'] ?? '', $u['password_hash'])) {
      unset($u['password_hash']);          // nunca se devuelve el hash
      respond(["ok" => true, "user" => $u]);
    }
    respond(["ok" => false, "msg" => "Credenciales inválidas"], 401);

  } elseif ($action === 'save_game') {
    $g = $body['game'] ?? null;
    if (!$g || !validUser($g['username'] ?? '')) respond(["ok" => false, "msg" => "Partida inválida"], 400);

    $pdo->beginTransaction();
    // Garantiza que el usuario exista (por ejemplo jugador_demo, que solo existía en local)
    $pdo->prepare("INSERT IGNORE INTO usuarios (username, password_hash) VALUES (?, '')")->execute([$g['username']]);

    $stmt = $pdo->prepare("INSERT IGNORE INTO partidas (id, username, color_jugador, dificultad, resultado, razon_fin, duracion_seg, precision_pct, estilo_detectado) VALUES (?,?,?,?,?,?,?,?,?)");
    $stmt->execute([$g['id'], $g['username'], $g['playerColor'], $g['difficulty'], $g['result'], $g['reason'] ?? null, $g['durationSec'], $g['accuracy'], $g['styleDetected'] ?? null]);

    $ms = $pdo->prepare("INSERT INTO movimientos_dataset (partida_id, username, numero_jugada, color, notacion_san, clasificacion, perdida_centipeones, patron_detectado, tiempo_analisis_ms) VALUES (?,?,?,?,?,?,?,?,?)");
    foreach (($body['moves'] ?? []) as $m) {
      $ms->execute([$g['id'], $g['username'], $m['ply'], $m['color'], $m['san'], $m['evalLabel'], $m['cpLoss'] ?? 0, $m['pattern'] ?? 'ninguno', $m['analysisMs'] ?? 0]);
    }

    if (!empty($body['stats'])) {
      $s = $body['stats'];
      $up = $pdo->prepare("UPDATE usuarios SET partidas_jugadas=?, victorias=?, derrotas=?, buenas_jugadas=?, imprecisiones=?, errores=?, errores_graves=?, estilo_detectado=? WHERE username=?");
      $up->execute([$s['gamesPlayed'] ?? 0, $s['wins'] ?? 0, $s['losses'] ?? 0, $s['goodMoves'] ?? 0, $s['inaccuracies'] ?? 0, $s['mistakes'] ?? 0, $s['blunders'] ?? 0, $s['styleMetrics']['playstyle'] ?? 'Equilibrado', $g['username']]);
    }
    $pdo->commit();
    respond(["ok" => true]);

  } else {
    respond(["ok" => false, "msg" => "Acción no válida"], 400);
  }
} catch (PDOException $e) {
  if ($pdo->inTransaction()) $pdo->rollBack();
  respond(["ok" => false, "msg" => "Error en la base de datos"], 500);
}
?>
