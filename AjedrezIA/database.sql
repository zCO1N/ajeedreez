-- Ejecutar en phpMyAdmin (http://localhost/phpmyadmin)
CREATE DATABASE IF NOT EXISTS jaquemate_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE jaquemate_ai;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  color_preferido CHAR(1) DEFAULT 'w',
  dificultad INT DEFAULT 2,
  tono_asistente VARCHAR(20) DEFAULT 'sarcastic',
  estilo_detectado VARCHAR(40) DEFAULT 'Equilibrado',
  partidas_jugadas INT DEFAULT 0,
  victorias INT DEFAULT 0,
  derrotas INT DEFAULT 0,
  buenas_jugadas INT DEFAULT 0,
  imprecisiones INT DEFAULT 0,
  errores INT DEFAULT 0,
  errores_graves INT DEFAULT 0,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS partidas (
  id VARCHAR(64) PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  color_jugador CHAR(1) NOT NULL,
  dificultad INT NOT NULL,
  resultado VARCHAR(20) NOT NULL,
  razon_fin VARCHAR(30) DEFAULT NULL,
  duracion_seg INT NOT NULL,
  precision_pct INT NOT NULL,
  estilo_detectado VARCHAR(40),
  fecha_registro DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (username) REFERENCES usuarios(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS movimientos_dataset (
  id INT AUTO_INCREMENT PRIMARY KEY,
  partida_id VARCHAR(64) NOT NULL,
  username VARCHAR(50) NOT NULL,
  numero_jugada INT NOT NULL,
  color CHAR(1) NOT NULL,
  notacion_san VARCHAR(16) NOT NULL,
  clasificacion VARCHAR(25) NOT NULL,
  perdida_centipeones INT DEFAULT 0,
  patron_detectado VARCHAR(40) DEFAULT 'ninguno',
  tiempo_analisis_ms INT DEFAULT 0,
  FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE
);
