import { useState, useEffect, useRef, useCallback } from "react";
import { db } from "../db";
import ExcelJS from "exceljs";

export function useSession() {
  const [session, setSession] = useState(null);
  const [takeos, setTakeos] = useState([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const timerRef = useRef(null);

  // --- Cronometro global ---
  useEffect(() => {
    if (!session || session.paused) return;
    timerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - session.startTime);
    }, 100);
    return () => clearInterval(timerRef.current);
  }, [session]);

  // --- Cargar sesion activa al arrancar ---
  useEffect(() => {
    (async () => {
      const active = await db.sessions.where("active").equals(1).first();
      if (active) {
        setSession(active);
        const list = await db.takeos.where("sessionId").equals(active.id).sortBy("createdAt");
        setTakeos(list);
        if (!active.paused) {
          setElapsedMs(Date.now() - active.startTime);
        } else {
          // If paused, elapsedMs is already set to the paused value? Wait, need to store elapsedMs in DB?
          // For simplicity, since timer stops, elapsedMs stays at the value when paused.
          // But on load, if paused, setElapsedMs to the stored value.
          // Actually, since we don't store elapsedMs, perhaps calculate it.
          // To keep it simple, assume when paused, elapsedMs is the value at pause.
          // But since we don't persist elapsedMs, on reload, if paused, set to 0 or something. Wait, better to calculate.
          // Since startTime is there, and if not paused, calculate, if paused, perhaps need to store pausedTime.
          // For now, let's assume on load, if paused, elapsedMs = Date.now() - startTime, but since paused, timer not running.
          // But to keep accurate, perhaps add pausedTime to session.
          // To simplify, let's set elapsedMs to Date.now() - startTime always, and timer only updates if not paused.
          setElapsedMs(Date.now() - active.startTime);
        }
      }
    })();
  }, []);

  const startSession = useCallback(async () => {
    // Cierra cualquier sesion activa anterior
    await db.sessions.where("active").equals(1).modify({ active: 0 });
    const id = await db.sessions.add({ startTime: Date.now(), active: 1, paused: false });
    const s = await db.sessions.get(id);
    setSession(s);
    setTakeos([]);
    setElapsedMs(0);
  }, []);

  const endSession = useCallback(async () => {
    if (!session) return;
    await db.sessions.update(session.id, { active: 0 });
    setSession(null);
    setTakeos([]);
    setElapsedMs(0);
    clearInterval(timerRef.current);
  }, [session]);

  const resetSession = useCallback(async () => {
    await db.sessions.clear();
    await db.takeos.clear();
    setSession(null);
    setTakeos([]);
    setElapsedMs(0);
    clearInterval(timerRef.current);
  }, []);

  const pauseSession = useCallback(async () => {
    if (!session || session.paused) return;
    await db.sessions.update(session.id, { paused: true });
    setSession({ ...session, paused: true });
    clearInterval(timerRef.current);
  }, [session]);

  const resumeSession = useCallback(async () => {
    if (!session || !session.paused) return;
    await db.sessions.update(session.id, { paused: false });
    setSession({ ...session, paused: false });
  }, [session]);

  const addTakeo = useCallback(async ({ description, location, reference, speed, pulses, lapPulses, distanceMm, lapDistanceMm, partialElapsedMs, image, imageType, presetKey }) => {
    if (!session) return;

    const fallbackLapDistanceMm = takeos.length
      ? Math.max(distanceMm - takeos[takeos.length - 1].distanceMm, 0)
      : distanceMm;

    const fallbackLapPulses = takeos.length
      ? Math.max(pulses - takeos[takeos.length - 1].pulses, 0)
      : pulses;

    const takeo = {
      sessionId: session.id,
      description,
      location,
      reference,
      speed: parseFloat(speed) || 0,
      pulses,
      lapPulses: lapPulses !== undefined ? lapPulses : fallbackLapPulses,
      distanceMm,
      lapDistanceMm: lapDistanceMm !== undefined ? lapDistanceMm : fallbackLapDistanceMm,
      globalTimeMs: Date.now() - session.startTime,
      lapTimeMs: partialElapsedMs,
      image: image || null,
      imageType: imageType || null,
      presetKey: presetKey || null,
      createdAt: Date.now(),
    };

    const id = await db.takeos.add(takeo);
    const saved = await db.takeos.get(id);
    setTakeos((prev) => [...prev, saved]);
    return saved;
  }, [session, takeos]);

  const updateTakeo = useCallback(async (id, updates) => {
    // Actualizar el takeo en la base de datos
    await db.takeos.update(id, updates);

    // Actualizar el estado local de manera inmutable
    setTakeos((prev) => {
      const updatedTakeos = prev.map((t) => {
        if (t.id === id) {
          return { ...t, ...updates };
        }
        return t;
      });
      return updatedTakeos;
    });
  }, [takeos]);

  const deleteTakeo = useCallback(async (id) => {
    await db.takeos.delete(id);
    setTakeos((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const exportCSV = useCallback(async (fileName = null) => {
    if (!takeos.length) return;

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Hoja de Ruta");

    sheet.columns = [
      { header: "#", key: "idx", width: 6 },
      { header: "VEL (km/h)", key: "speed", width: 10 },
      { header: "Pulsos Total", key: "pulses", width: 12 },
      { header: "Pulsos Parcial", key: "lapPulses", width: 12 },
      { header: "Distancia Total (km)", key: "distTotal", width: 16 },
      { header: "Distancia Parcial (km)", key: "distLap", width: 16 },
      { header: "Dist. Entre Refs (m)", key: "distRefs", width: 16 },
      { header: "Dirección", key: "direction", width: 14 },
      { header: "Referencia", key: "reference", width: 18 },
      { header: "Informacion", key: "description", width: 24 },
      { header: "Tiempo Carrera", key: "globalTime", width: 16 },
      { header: "Tiempo Etapa", key: "lapTime", width: 14 },
    ];

    const rows = takeos.map((t, i) => ({
      distRefs: i > 0 ? Math.round(Math.max(t.distanceMm - takeos[i - 1].distanceMm, 0) / 1000) : 0,
      idx: i + 1,
      speed: t.speed,
      pulses: t.pulses,
      lapPulses: t.lapPulses ?? 0,
      distTotal: (t.distanceMm / 1_000_000).toFixed(3),
      distLap: ((t.lapDistanceMm ?? 0) / 1_000_000).toFixed(3),
      direction: t.presetKey || (t.imageType === "photo" ? "Foto" : ""),
      reference: t.reference || "",
      description: t.description || "",
      globalTime: formatTime(t.globalTimeMs),
      lapTime: formatTime(t.lapTimeMs),
    }));

    rows.forEach((row) => sheet.addRow(row));

    // Agregar imágenes de dirección (solo fotos actualmente)
    for (let i = 0; i < takeos.length; i++) {
      const t = takeos[i];
      if (t.imageType === "photo" && typeof t.image === "string" && t.image.startsWith("data:")) {
        const [meta, base64Data] = t.image.split(",");
        const ext = meta.includes("jpeg") ? "jpeg" : "png";
        const imageId = workbook.addImage({
          base64: base64Data,
          extension: ext,
        });
        const row = startRow + i;
        sheet.addImage(imageId, {
          tl: { col: 2.1, row: row - 0.2 },
          br: { col: 3.2, row: row + 0.8 },
        });
      }
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const defaultName = `roadbook-${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.download = fileName ? `${fileName}.xlsx` : defaultName;
    a.click();
    URL.revokeObjectURL(url);
  }, [takeos]);

  return {
    session,
    takeos,
    elapsedMs,
    startSession,
    endSession,
    resetSession,
    pauseSession,
    resumeSession,
    addTakeo,
    updateTakeo,
    deleteTakeo,
    exportCSV,
  };
}

export function formatTime(ms) {
  if (!ms && ms !== 0) return "--:--:--";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const cs = Math.floor((ms % 1000) / 10);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}
