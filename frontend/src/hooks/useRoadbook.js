import { useState, useEffect, useRef, useCallback } from "react";

// En produccion (ESP32) el host es 192.168.4.1 y el WS corre en el mismo servidor.
// En desarrollo local el simulador corre en localhost:8080.
const isLocalhost = location.hostname === "localhost" || location.hostname === "127.0.0.1";
const WS_URL = isLocalhost ? `ws://localhost:8080` : `ws://${location.hostname}/ws`;

export function useRoadbook() {
  const [connected, setConnected] = useState(false);
  const [pulses, setPulses] = useState(0);
  const [distanceMm, setDistanceMm] = useState(0);
  const [factor, setFactor] = useState(333.3);
  const wsRef = useRef(null);
  const reconnectTimer = useRef(null);
  const [isSessionActive, setIsSessionActive] = useState(false);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      setConnected(true);
      clearTimeout(reconnectTimer.current);
    };

    ws.onclose = () => {
      setConnected(false);
      reconnectTimer.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => ws.close();

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.pulses !== undefined) setPulses(data.pulses);
      } catch {
        // ignore malformed messages
      }
    };

    wsRef.current = ws;
  }, []);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  useEffect(() => {
    if (!connected) {
      setPulses(0); // Reiniciar los pulsos cuando no hay conexión
    }
  }, [connected]);

  const send = useCallback((payload) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const resetPulses = useCallback(() => {
    setPulses(0); // Reiniciar el estado de los pulsos
    send({ cmd: "reset" }); // Enviar comando de reinicio al servidor
  }, [send]);

  const updateFactor = useCallback((_value) => {
    // Factor is now managed entirely in the frontend (localStorage/calibration UI)
  }, []);

  const startPulseReception = useCallback(() => {
    setIsSessionActive(true); // Activar la recepción de pulsos
  }, []);

  const stopPulseReception = useCallback(() => {
    setIsSessionActive(false); // Detener la recepción de pulsos
    setPulses(0); // Reiniciar pulsos
    setDistanceMm(0); // Reiniciar distancia
  }, []);

  return { connected, pulses, distanceMm, factor, resetPulses, updateFactor, startPulseReception, stopPulseReception };
}
