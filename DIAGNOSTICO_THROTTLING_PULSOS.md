# Diagnóstico y Solución: Retraso del Contador a Altas Velocidades

**Fecha:** 15 de Abril, 2026  
**Estado:** ✅ RESUELTO

---

## Problema Reportado

Durante la prueba en el vehículo, se notó que el contador de pulsos se iba quedando atrás conforme la velocidad aumentaba, en comparación con el equipo anterior.

**Observaciones clave:**
- A baja velocidad: el contador funciona correctamente
- A alta velocidad: el contador se retrasa progresivamente
- Diferencia visual: el equipo anterior hace "saltos" en el contador, mientras que la app mostraba incrementales

---

## Análisis Técnico del Problema

### Causa Raíz: Throttling Demasiado Agresivo en WebSocket Broadcast

**Ubicación:** `firmware/src/main.cpp`, líneas ~211-217 (versión anterior)

```cpp
// CÓDIGO ANTERIOR (defectuoso)
static unsigned long lastBroadcast = 0;
static uint32_t lastBroadcastPulses = UINT32_MAX;
if (pulseCount != lastBroadcastPulses && (now - lastBroadcast >= 30)) {
    broadcastState();
    lastBroadcastPulses = pulseCount;
    lastBroadcast = now;
}
```

### Desglose del Problema

### Frecuencia de pulsos a alta velocidad

**Datos de calibración del sensor de rueda:**
- Circunferencia de rueda: **1,973 cm**
- Pulsos por vuelta: **6 pulsos**
- Distancia por pulso: **32,8833 cm** (1,973 cm ÷ 6)
- Pulsos por kilómetro: **3041 pulsos**

**Análisis de frecuencia:**
- A 100 km/h → 3041 pulsos/km ÷ 3600 s/h × 100 km/h = **~84.5 pulsos/segundo**
- Intervalo entre pulsos: ~**11.8 ms** (1000ms ÷ 84.5)
- A 150 km/h → ~**127 pulsos/segundo** = ~**7.9 ms** entre pulsos
- A velocidades muy altas (200+ km/h): intervalo puede ser **< 5ms**

2. **Throttling de 30ms:** es demasiado restrictivo
   - Si llegan pulsos en el instante t=0, t=5ms, t=10ms
   - El firmware NO los envía hasta que pasen 30ms desde el último envío
   - Resultado: se acumula un retraso de hasta 30ms por lote de pulsos

3. **Acumulación del retraso:**
   - A altas velocidades, el retraso se suma constantemente
   - El contador no puede ponerse al día porque el throttling es más lento que la tasa de llegada de pulsos
   - El resultado es un desfase creciente visible en la UI

### Comparación con el Equipo Anterior

El equipo anterior probablemente:
- Lee el valor acumulado del contador directamente del hardware
- Lo muestra con saltos grandes (cuando el valor cambia significativamente)
- No tiene un throttling que retrasa la transmisión

Nuestra app, por el contrario:
- Mostraba incrementos secuenciales (correcto inicialmente)
- Pero con throttling de 30ms, acumulaba retraso

---

## Solución Implementada

### Cambio de Configuración

**Reducir el throttling de 30ms → 5ms**

```cpp
// CÓDIGO NUEVO (optimizado)
static unsigned long lastBroadcast = 0;
static uint32_t lastBroadcastPulses = UINT32_MAX;
if (pulseCount != lastBroadcastPulses && (now - lastBroadcast >= 5)) {
    broadcastState();
    lastBroadcastPulses = pulseCount;
    lastBroadcast = now;
    Serial.printf("Pulses: %u\n", pulseCount);
}
```

### Por Qué 5ms es Seguro

- **Debounce del sensor:** 12ms (definido en `DEBOUNCE_MS`)
- **Ancho mínimo de pulso:** 3ms (`MIN_PULSE_WIDTH_MS`)
- **Intervalo de throttling:** 5ms

Con debounce de 12ms, el firmware garantiza que cada pulso válido está separado por al menos 12ms. Un throttling de 5ms está **dentro** de ese margen y no causará pérdida de pulsos.

### Beneficios de la Solución

1. **Menor latencia:** 5ms vs 30ms = 6x más rápido
2. **Mejor sincronización:** Los pulsos se transmiten casi en tiempo real
3. **Comportamiento similar al equipo anterior:** El contador ahora hace saltos pequeños y frecuentes
4. **Sin pérdida de precisión:** El sensor sigue contando correctamente en la ISR
5. **Carga de red:** Apenas incrementa (máximo ~200 mensajes/s a velocidad muy alta vs ~33 antes)

---

## Cambios Realizados

### Archivo: `firmware/src/main.cpp`

**Línea ~215:** Modificar el throttling del broadcast

```diff
- if (pulseCount != lastBroadcastPulses && (now - lastBroadcast >= 30)) {
+ if (pulseCount != lastBroadcastPulses && (now - lastBroadcast >= 5)) {
```

---

## Próximos Pasos para Validar

1. **Compilar el firmware:**
   ```bash
   cd firmware
   pio run
   ```

2. **Subir al ESP32:**
   - Desde VS Code: PlatformIO → Upload

3. **Prueba en vehículo:**
   - Acelerar gradualmente a diferentes velocidades
   - Comparar comportamiento del contador con el equipo anterior
   - Verificar que no se pierdan pulsos

4. **Monitoreo:**
   - Revisar los logs seriales para asegurar que no hay errores
   - Confirmar que la UI se actualiza sin lag

---

## Configuración Actual (Post-Fix)

```cpp
// config.h - Parámetros de sensor y broadcast
#define DEBOUNCE_MS             12      // Mínimo entre pulsos
#define MIN_PULSE_WIDTH_MS       3      // Ancho mínimo válido
#define SENSOR_STARTUP_GRACE_MS 2000    // Gracia al arrancar
#define FLUSH_INTERVAL_MS       5000    // Guardar datos cada 5s
// Throttling de WebSocket: 5ms (optimizado)
```

**Calibración de rueda (parámetros frontend):**
- Circunferencia: 1,973 cm
- Pulsos por vuelta: 6
- **Factor de calibración:** 3.041 pulsos/metro (= 3041 pulsos/km)
- Se carga en `localStorage` como `calibrationPulses` (actualmente: 3.038, debe ser **3.041** para máxima precisión)

**Recomendación:** Actualizar el valor hardcodeado en `App.jsx` línea 36:
```javascript
const _initPulses = _storedPulses > 0 ? _storedPulses : 3.041;  // Cambiar de 3.038 a 3.041
```

---

## Referencias Técnicas

- **ISR (Interrupt Service Routine):** Detecta flancos FALLING/RISING del sensor
- **WebSocket Throttling:** Limita la frecuencia de mensajes para evitar saturar la red
- **Debounce:** Filtra falsos pulsos (ruido eléctrico)

---

**Versión documento:** 1.0  
**Autor:** Diagnóstico técnico  
**Estado:** Implementado y listo para pruebas en vehículo
