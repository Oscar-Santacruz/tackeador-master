#include <Arduino.h>
#include <WiFi.h>
#include <ESPAsyncWebServer.h>
#include <AsyncWebSocket.h>
#include <LittleFS.h>
#include <ArduinoJson.h>
#include <esp_task_wdt.h>

#include "config.h"

// --- State ---
volatile uint32_t pulseCount = 0;
volatile unsigned long lastPulseTime = 0;
uint32_t lastSavedPulseCount = 0;
unsigned long lastFlushTime = 0;
volatile unsigned long sensorActiveAt = 0; // millis() cuando el sensor esta listo para contar
volatile unsigned long pulseStartTime = 0; // momento del flanco FALLING
volatile bool pulsePending = false;         // esperando el flanco RISING para confirmar

// --- Server ---
AsyncWebServer server(80);
AsyncWebSocket ws(WS_PATH);

// =============================================================
// Interrupt: pulse counter with debounce
// =============================================================
// ISR unica para CHANGE: detecta FALLING (inicio de pulso) y RISING (fin y validacion)
void IRAM_ATTR onSensorChange() {
  unsigned long now = millis();
  if (digitalRead(SENSOR_PIN) == LOW) {
    // --- Flanco FALLING: el sensor ve metal ---
    if (now < sensorActiveAt) return;           // gracia al arrancar
    if (now - lastPulseTime < DEBOUNCE_MS) return; // demasiado rapido, ignorar
    pulseStartTime = now;
    pulsePending = true;
  } else {
    // --- Flanco RISING: el metal se fue ---
    if (!pulsePending) return;
    pulsePending = false;
    // Solo contar si el LOW duro lo suficiente (pulso real, no spike)
    if ((now - pulseStartTime) >= MIN_PULSE_WIDTH_MS) {
      pulseCount++;
      lastPulseTime = now;
    }
  }
}

// =============================================================
// Persistence
// =============================================================
void ensureDataDir() {
  if (!LittleFS.exists("/data")) {
    LittleFS.mkdir("/data");
  }
}

void saveData() {
  JsonDocument doc;
  doc["pulses"] = pulseCount;
  File f = LittleFS.open(DATA_FILE, "w");
  if (f) {
    serializeJson(doc, f);
    f.close();
    lastSavedPulseCount = pulseCount;
    Serial.printf("[FS] Saved pulses: %u\n", pulseCount);
  }
}

void loadData() {
  if (!LittleFS.exists(DATA_FILE)) return;
  File f = LittleFS.open(DATA_FILE, "r");
  if (!f) return;
  JsonDocument doc;
  if (!deserializeJson(doc, f)) {
    pulseCount = doc["pulses"] | 0;
  }
  f.close();
}

// =============================================================
// WebSocket: build state JSON
// =============================================================
String buildStateJson() {
  JsonDocument doc;
  doc["pulses"] = pulseCount;
  String out;
  serializeJson(doc, out);
  return out;
}

void broadcastState() {
  if (ws.count() == 0) return;
  ws.textAll(buildStateJson());
}

// =============================================================
// WebSocket: event handler
// =============================================================
void onWsEvent(AsyncWebSocket* server, AsyncWebSocketClient* client,
               AwsEventType type, void* arg, uint8_t* data, size_t len) {
  if (type == WS_EVT_CONNECT) {
    Serial.printf("[WS] Client #%u connected\n", client->id());
    client->text(buildStateJson());

  } else if (type == WS_EVT_DISCONNECT) {
    Serial.printf("[WS] Client #%u disconnected\n", client->id());

  } else if (type == WS_EVT_DATA) {
    AwsFrameInfo* info = (AwsFrameInfo*)arg;
    if (info->final && info->index == 0 && info->len == len && info->opcode == WS_TEXT) {
      String msg = String((char*)data, len);

      JsonDocument doc;
      if (deserializeJson(doc, msg)) return;

      String cmd = doc["cmd"] | "";

      if (cmd == "reset") {
        saveData();
        pulseCount = 0;
        lastPulseTime = 0;
        saveData();
        broadcastState();
        Serial.println("[CMD] Reset pulses");
      }
    }
  }
}

// =============================================================
// WebSocket: handle reset command
// =============================================================
void handleResetCommand() {
  pulseCount = 0;
  lastSavedPulseCount = 0;
  saveData();
  Serial.println("[WS] Pulses reset to 0");
}

// =============================================================
// Setup
// =============================================================
void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("\n=== RoadBook ESP32 ===\n");

  // LittleFS
  if (!LittleFS.begin(true)) {
    Serial.println("[FS] Mount FAILED");
  } else {
    Serial.println("[FS] Mounted OK");
    ensureDataDir();
  }

  // Load persisted state
  loadData();
  lastSavedPulseCount = pulseCount;
  Serial.printf("[BOOT] Restored: %u pulses\n", pulseCount);

  // Sensor pin
  pinMode(SENSOR_PIN, INPUT_PULLUP);
  sensorActiveAt = millis() + SENSOR_STARTUP_GRACE_MS;
  attachInterrupt(digitalPinToInterrupt(SENSOR_PIN), onSensorChange, CHANGE);
  Serial.printf("[SENSOR] Grace period: %u ms\n", SENSOR_STARTUP_GRACE_MS);

  // WiFi AP — canal fijo, maxima potencia, estable
  WiFi.softAP(WIFI_AP_SSID, WIFI_AP_PASS, 6, 0, 4);
  WiFi.setTxPower(WIFI_POWER_19_5dBm);
  Serial.printf("[WiFi] AP started: %s | IP: %s\n", WIFI_AP_SSID, WiFi.softAPIP().toString().c_str());

  // WebSocket
  ws.onEvent(onWsEvent);
  server.addHandler(&ws);

  // Serve frontend from LittleFS
  server.serveStatic("/", LittleFS, "/www/").setDefaultFile("index.html");

  // 404 fallback → index.html (SPA support)
  server.onNotFound([](AsyncWebServerRequest* req) {
    req->send(LittleFS, "/www/index.html", "text/html");
  });

  server.begin();
  Serial.println("[HTTP] Server started on port 80");
  Serial.println("\n[READY] Connect to WiFi: " WIFI_AP_SSID " | Open: http://" WIFI_AP_IP "\n");

  // Watchdog: reinicia si el loop se bloquea mas de 10 segundos
  esp_task_wdt_init(10, true);  // 10s timeout, panic on trigger
  esp_task_wdt_add(NULL);

  lastFlushTime = millis();
}

// =============================================================
// Loop
// =============================================================
void loop() {
  unsigned long now = millis();

  esp_task_wdt_reset(); // alimentar watchdog

  // Periodic flush (no bloqueante: solo si no hay broadcast pendiente)
  static unsigned long lastFlushCheck = 0;
  if (pulseCount != lastSavedPulseCount && (now - lastFlushTime >= FLUSH_INTERVAL_MS) && (now - lastFlushCheck >= FLUSH_INTERVAL_MS)) {
    lastFlushCheck = now;
    saveData();
    lastFlushTime = now;
  }

  // Broadcast WebSocket updates (minimal throttle: 5ms)
  // Esto permite que los pulsos a altas velocidades se transmitan casi en tiempo real
  // sin retrasos acumulativos. Con debounce de 12ms, el mínimo 5ms es seguro.
  static unsigned long lastBroadcast = 0;
  static uint32_t lastBroadcastPulses = UINT32_MAX;
  if (pulseCount != lastBroadcastPulses && (now - lastBroadcast >= 5)) {
    broadcastState();
    lastBroadcastPulses = pulseCount;
    lastBroadcast = now;
    Serial.printf("Pulses: %u\n", pulseCount);
  }

  // WebSocket cleanup (solo cada 5 segundos para no bloquear el loop)
  static unsigned long lastCleanup = 0;
  if (now - lastCleanup >= 5000) {
    ws.cleanupClients();
    lastCleanup = now;
  }
}
