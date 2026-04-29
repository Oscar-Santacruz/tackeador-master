#pragma once

// --- Pin Configuration ---
//
// Sensor inductivo / Hall de rueda (3 cables):
//   Alimentacion (marron/rojo) → 12V vehiculo
//   Negativo     (azul/negro)  → GND ESP32 y GND vehiculo (masa comun)
//   Señal        (negro/naranja) → GPIO 18
//
// IMPORTANTE: si el sensor es NPN colector abierto (el mas comun en rally),
// la señal es segura directo al GPIO (el sensor solo jala a GND, nunca empuja 12V).
// Si la señal entrega 12V activos, usar divisor de tension antes del pin.
//
#define SENSOR_PIN        18    // GPIO 18 - señal del sensor de rueda
#define SENSOR_ACTIVE_LOW true  // NPN: activo en bajo (FALLING)

// --- Debounce / Pulse validation ---
#define DEBOUNCE_MS             12    // ms minimos entre pulsos: evita contar el mismo diente dos veces
#define MIN_PULSE_WIDTH_MS       3    // duracion minima del LOW para ser pulso valido (filtra spikes)
                                      // Si el vehiculo esta parado sobre metal, el LOW no sube → nunca cuenta
#define SENSOR_STARTUP_GRACE_MS 2000  // ms de gracia al arrancar: ignora pulsos mientras el sensor se estabiliza

// --- Persistence ---
#define FLUSH_INTERVAL_MS 5000  // Guardar en LittleFS cada 5 segundos
#define DATA_FILE         "/data/pulses.json"

// --- WiFi AP ---
#define WIFI_AP_SSID      "RoadBook-AP"
#define WIFI_AP_PASS      "roadbook1"  // minimo 8 caracteres
#define WIFI_AP_IP        "192.168.4.1"

// --- WebSocket ---
#define WS_PATH           "/ws"
