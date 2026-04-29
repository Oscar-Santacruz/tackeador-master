import { useCallback, useEffect, useRef, useState } from "react";
import { useRoadbook } from "./hooks/useRoadbook";
import { useSession, formatTime } from "./hooks/useSession";
import { ImagePicker } from "./components/ImagePicker";
import { NavIcon } from "./icons/navIcons";
import "./App.css";

export default function App() {
  const { connected, pulses, distanceMm, startPulseReception, stopPulseReception, resetPulses } = useRoadbook();
  const { session, takeos, elapsedMs, startSession, endSession, resetSession, pauseSession, resumeSession, addTakeo, updateTakeo, deleteTakeo, exportCSV } = useSession();

  const [description, setDescription] = useState("");
  const [speed, setSpeed] = useState("30");

  const [stageActive, setStageActive] = useState(false);
  const [stagePaused, setStagePaused] = useState(false);
  const [stageElapsedMs, setStageElapsedMs] = useState(0);
  const stageStartTimeRef = useRef(0);   // ref: nunca tiene valor stale
  const stageAccumulatedMs = useRef(0);  // tiempo acumulado antes de la pausa
  const [stageStartDistanceMm, setStageStartDistanceMm] = useState(0);
  const [stageNumber, setStageNumber] = useState(0);

  // Calcula el tiempo de etapa exacto en el momento que se llama (sin depender de estado)
  const getStageElapsed = useCallback(() => {
    if (!stageActive) return 0;
    if (stagePaused) return stageAccumulatedMs.current;
    return stageAccumulatedMs.current + (Date.now() - stageStartTimeRef.current);
  }, [stageActive, stagePaused]);

  const [image, setImage] = useState(null);
  const [sessionStartDistanceMm, setSessionStartDistanceMm] = useState(0);

  // Calibración: inicializar directo desde localStorage para que persista entre recargas
  // Rueda: 1,973 cm circunferencia × 6 pulsos/vuelta = 3,041 pulsos/metro
  const _storedPulses = Number(localStorage.getItem("calibrationPulses"));
  const _storedMeters = Number(localStorage.getItem("calibrationMeters"));
  const _initPulses = _storedPulses > 0 ? _storedPulses : 3.041;
  const _initMeters = _storedMeters > 0 ? _storedMeters : 1;
  const [calibrationPulses, setCalibrationPulses] = useState(_initPulses);
  const [calibrationMeters, setCalibrationMeters] = useState(_initMeters);
  const [calibrationPulsesStr, setCalibrationPulsesStr] = useState(String(_initPulses).replace('.', ','));
  const [calibrationMetersStr, setCalibrationMetersStr] = useState(String(_initMeters).replace('.', ','));

  const calibrationRatio = calibrationPulses > 0 && calibrationMeters > 0 ? calibrationMeters / calibrationPulses : 0;
  const computedDistanceMm = calibrationRatio > 0 ? pulses * calibrationRatio * 1000 : distanceMm;

  // Guardar calibración en localStorage cada vez que cambia
  useEffect(() => {
    localStorage.setItem("calibrationPulses", calibrationPulses);
    localStorage.setItem("calibrationMeters", calibrationMeters);
  }, [calibrationPulses, calibrationMeters]);

  useEffect(() => {
    if (!stageActive || stagePaused) return;
    const timer = setInterval(() => {
      setStageElapsedMs(stageAccumulatedMs.current + (Date.now() - stageStartTimeRef.current));
    }, 100);
    return () => clearInterval(timer);
  }, [stageActive, stagePaused]);

  useEffect(() => {
    // Reset all states on page load
    setSessionStartDistanceMm(0);
    setStageActive(false);
    setStagePaused(false);
    setStageElapsedMs(0);
    setStageStartDistanceMm(0);
  }, []);

  useEffect(() => {
    if (!session) {
      setSessionStartDistanceMm(0);
      setStageActive(false);
      setStagePaused(false);
      setStageElapsedMs(0);
      setStageStartDistanceMm(0);
      setStageNumber(0);
      // NO resetear calibración — es dato del vehículo, no de la sesión
    }
  }, [session]);

  const handleStartSession = () => {
    startPulseReception();
    startSession();
    setSessionStartDistanceMm(computedDistanceMm);
  };

  const handleEndSession = () => {
    stopPulseReception();
    endSession();
    setSessionStartDistanceMm(0);
    setStageActive(false);
    setStagePaused(false);
    setStageElapsedMs(0);
    setStageStartDistanceMm(0);
    setStageNumber(0);
  };

  const handlePauseResume = () => {
    if (session.paused) {
      resumeSession();
    } else {
      pauseSession();
    }
  };

  const startStage = async () => {
    if (!session) return;
    const newStageNumber = stageNumber + 1;
    setStageNumber(newStageNumber);
    stageAccumulatedMs.current = 0;
    stageStartTimeRef.current = Date.now();
    setStageElapsedMs(0);
    setStageActive(true);
    setStagePaused(false);
    setStageStartDistanceMm(computedDistanceMm);
    await addTakeo({
      description: `Etapa ${newStageNumber}`,
      location: "",
      reference: `Etapa ${newStageNumber}`,
      speed: parseFloat(speed) || 0,
      pulses,
      lapPulses: Math.max(pulses - (lastTakeo?.pulses ?? 0), 0),
      distanceMm: computedDistanceMm,
      lapDistanceMm: partialDistanceMm,
      partialElapsedMs: 0,
      image: null,
      imageType: null,
      presetKey: null,
    });
  };

  const pauseStage = () => {
    if (!stageActive) return;
    if (stagePaused) {
      // Reanudar: nuevo punto de arranque, el acumulado ya está en ref
      stageStartTimeRef.current = Date.now();
      setStagePaused(false);
    } else {
      // Pausar: guardar el tiempo exacto acumulado
      stageAccumulatedMs.current = getStageElapsed();
      setStagePaused(true);
    }
  };

  const endStage = async () => {
    await addTakeo({
      description: `Fin Etapa ${stageNumber}`,
      location: "",
      reference: `Fin Etapa ${stageNumber}`,
      speed: parseFloat(speed) || 0,
      pulses,
      lapPulses: Math.max(pulses - (lastTakeo?.pulses ?? 0), 0),
      distanceMm: computedDistanceMm,
      lapDistanceMm: stageDistanceMm,
      partialElapsedMs: getStageElapsed(),
      image: null,
      imageType: null,
      presetKey: null,
    });
    setStageActive(false);
    setStagePaused(false);
    setStageElapsedMs(0);
    setStageStartDistanceMm(0);
  };

  useEffect(() => {
    const tryLockLandscape = async () => {
      try {
        if (window.matchMedia("(max-width: 1024px)").matches) {
          await screen.orientation?.lock?.("landscape");
        }
      } catch {
        // Algunos navegadores solo permiten esto en PWA/fullscreen.
      }
    };

    void tryLockLandscape();
    window.addEventListener("pointerdown", tryLockLandscape, { once: true });

    return () => window.removeEventListener("pointerdown", tryLockLandscape);
  }, []);

  const handleTaquear = async () => {
    if (!session || !stageActive) return; // Validar que haya una etapa activa

    // Ambos parciales miden desde el ULTIMO takeo (referencia anterior)
    const prevDistanceMm = lastTakeo ? lastTakeo.distanceMm : stageStartDistanceMm;
    const prevPulses = lastTakeo?.pulses ?? 0;
    const lapDistanceMm = Math.max(computedDistanceMm - prevDistanceMm, 0);
    const lapPulses = Math.max(pulses - prevPulses, 0);

    await addTakeo({
      description,
      location: "",
      reference: "",
      speed,
      pulses,
      lapPulses,
      distanceMm: computedDistanceMm,
      lapDistanceMm,
      partialElapsedMs: getStageElapsed(), // tiempo exacto de etapa en este instante
      image: image?.data || null,
      imageType: image?.type || null,
      presetKey: image?.presetKey || null,
    });
    setDescription("");
    setImage(null);
  };

  const distKm = computedDistanceMm / 1_000_000;
  const lastTakeo = takeos.length ? takeos[takeos.length - 1] : null;
  const lapStartDistanceMm = lastTakeo ? lastTakeo.distanceMm : sessionStartDistanceMm;
  const partialDistanceMm = Math.max(computedDistanceMm - lapStartDistanceMm, 0);
  const partialKm = partialDistanceMm / 1_000_000;
  const lapStartTime = lastTakeo ? lastTakeo.createdAt : session ? session.startTime : Date.now();
  const partialElapsedMs = session ? Date.now() - lapStartTime : 0;

  const stageDistanceMm = stageActive ? Math.max(computedDistanceMm - stageStartDistanceMm, 0) : 0;
  const stageKm = stageDistanceMm / 1_000_000;

  return (
    <div className="app-shell">
      <div className="app">
        <header className="app-header">
          <div className="app-title">
            <WifiIcon />
            <span>CVAP Touring</span>
          </div>
          <div className={`conn-badge ${connected ? "online" : "offline"}`}>
            <span className="conn-dot" />
            {connected ? "Conectado" : "Sin señal"}
          </div>
        </header>


        <main className="app-content">
          <div className="session-pad">
            <div className="session-title">Controles de Carrera</div>
            <div className="race-buttons">
              <button className="btn btn-start" onClick={handleStartSession} disabled={session}>
                Inicio Carrera
              </button>
              <button className="btn btn-end" onClick={handleEndSession} disabled={!session}>
                Fin Carrera
              </button>
              <button className="btn btn-reset" onClick={() => { resetPulses(); resetSession(); }}>
                Reset
              </button>
            </div>
            <div className="race-buttons">
              <button className="btn btn-start" onClick={startStage} disabled={!session || stageActive}>
                Inicio Etapa
              </button>
              <button className="btn btn-pause" onClick={pauseStage} disabled={!session || !stageActive}>
                {stagePaused ? "Reanudar Etapa" : "Pausa Etapa"}
              </button>
              <button className="btn btn-end" onClick={endStage} disabled={!session || !stageActive}>
                Fin Etapa
              </button>
            </div>
          </div>

          <section className="dashboard">
            <div className="card">
              <span className="card-label">CALIBRACION</span>
              <div className="calibration-row" style={{flexDirection: 'column', alignItems: 'flex-start', gap: '0.5rem'}}>
                <div style={{display: 'flex', gap: '0.4rem', alignItems: 'center'}}>
                  <span style={{fontWeight: '700', fontSize: '0.75rem'}}>Pulsos:</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={calibrationPulsesStr}
                    onChange={(e) => setCalibrationPulsesStr(e.target.value)}
                    onBlur={(e) => {
                      const v = parseFloat(e.target.value.replace(',', '.'));
                      if (v > 0) {
                        setCalibrationPulses(v);
                        setCalibrationPulsesStr(String(v).replace('.', ','));
                      } else {
                        setCalibrationPulsesStr(String(calibrationPulses).replace('.', ','));
                      }
                    }}
                    style={{width: '80px', padding: '0.2rem', fontSize: '0.85rem'}}
                  />
                </div>
                <div style={{display: 'flex', gap: '0.4rem', alignItems: 'center'}}>
                  <span style={{fontWeight: '700', fontSize: '0.75rem'}}>Metro:</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={calibrationMetersStr}
                    onChange={(e) => setCalibrationMetersStr(e.target.value)}
                    onBlur={(e) => {
                      const v = parseFloat(e.target.value.replace(',', '.'));
                      if (v > 0) {
                        setCalibrationMeters(v);
                        setCalibrationMetersStr(String(v).replace('.', ','));
                      } else {
                        setCalibrationMetersStr(String(calibrationMeters).replace('.', ','));
                      }
                    }}
                    style={{width: '80px', padding: '0.2rem', fontSize: '0.85rem'}}
                  />
                </div>
                <div style={{fontSize: '0.72rem', opacity: 0.85}}>
                  Relación: 1 pulso = {(calibrationMeters / calibrationPulses || 0).toFixed(4)} m
                </div>
              </div>
            </div>
            <div className="card">
              <span className="card-label">Tiempo de carrera</span>
              <div className="card-value timer">{formatTime(elapsedMs)}</div>
            </div>
            <div className="card">
              <span className="card-label">Distancia Carrera</span>
              <div className="card-value">{distKm.toFixed(3)} <small>km</small></div>
            </div>
            <div className="card">
              <span className="card-label">Tiempo Parcial (Etapa)</span>
              <div className="card-value timer">{formatTime(stageElapsedMs)}</div>
            </div>
            <div className="card">
              <span className="card-label">Distancia Parcial (Etapa)</span>
              <div className="card-value">{stageKm.toFixed(3)} <small>km</small></div>
            </div>
            <div className="card">
              <div className="card-title">Pulsos</div>
              <div className="card-value">{pulses}</div>
            </div>
          </section>

          <section className="taqueador">
            <div className="section-header">
              <div className="section-title">
                <RouteIcon />
                <span>Taqueador — Hoja de Ruta</span>
              </div>
              <button className="btn btn-export" onClick={() => {
                const name = prompt("Nombre del archivo Excel", `roadbook-${new Date().toISOString().slice(0, 10)}`);
                if (name) exportCSV(name);
              }} disabled={!takeos.length}>
                <DownloadIcon />
                Exportar Excel
              </button>
            </div>

            <ImagePicker value={image} onChange={setImage} />

            <div className="form-field">
              <label>Descripción / Detalles</label>
              <input
                type="text"
                placeholder="Ej: Curva cerrada a la derecha"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <button
              className="btn btn-taquear"
              onClick={handleTaquear}
              disabled={!session || session.paused || !connected}
            >
              <FlagIcon />
              TAQUEAR
            </button>
          </section>

          <section className="takeo-list">
            <div className="section-header">
              <span className="section-label">Registro de referencias</span>
              <span className="section-count">{takeos.length} Referencias totales</span>
            </div>
            {takeos.length === 0 ? (
              <p className="empty-msg">Todavía no hay referencias. ¡Empezá a taquear!</p>
            ) : (
              <div className="table-wrapper">
                <table className="takeo-table">
                  <thead>
                    <tr>
                      <th>VEL<br/><small>km/h</small></th>
                      <th>PULSOS<br/><small>total</small></th>
                      <th>PULSOS<br/><small>parcial</small></th>
                      <th>TOTAL<br/><small>km</small></th>
                      <th>PARCIAL<br/><small>km</small></th>
                      <th>DIST REFS<br/><small>metros</small></th>
                      <th>DIRECCIÓN</th>
                      <th>REFERENCIA</th>
                      <th>INFORMACION</th>
                      <th>TIEMPO CARRERA</th>
                      <th>TIEMPO ETAPA</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...takeos].reverse().map((t, i, arr) => {
                      const prevTakeo = arr[i + 1]; // arr está invertido: siguiente en arr = anterior cronológico
                      const distRefsM = prevTakeo ? Math.round(Math.max(t.distanceMm - prevTakeo.distanceMm, 0) / 1000) : 0;
                      return (
                      <tr key={t.id}>
                        <td>{t.speed > 0 ? t.speed.toFixed(1) : "0"}</td>
                        <td className="pulses-cell">{t.pulses}</td>
                        <td className="pulses-cell">{t.lapPulses ?? 0}</td>
                        <td>{(t.distanceMm / 1_000_000).toFixed(3)}</td>
                        <td>{((t.lapDistanceMm ?? 0) / 1_000_000).toFixed(3)}</td>
                        <td>{distRefsM}</td>
                        <td style={{ textAlign: "center" }}>
                          {t.imageType === "photo" ? (
                            <img src={t.image} alt="dir" style={{ width: 32, height: 32, borderRadius: 4 }} />
                          ) : t.imageType === "preset" ? (
                            <NavIcon iconKey={t.presetKey} size={28} />
                          ) : (
                            "-"
                          )}
                        </td>
                        <td>
                          <input
                            type="text"
                            value={t.reference || ""}
                            onChange={(e) => updateTakeo(t.id, { reference: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={t.description || ""}
                            onChange={(e) => updateTakeo(t.id, { description: e.target.value })}
                          />
                        </td>
                        <td>{formatTime(t.globalTimeMs)}</td>
                        <td>{formatTime(t.lapTimeMs)}</td>
                        <td>
                          <button className="btn btn-small" onClick={() => deleteTakeo(t.id)}>
                            Eliminar
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}

function WifiIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/></svg>;
}
function RouteIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"/><polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/></svg>;
}
function DownloadIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>;
}
function FlagIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15" stroke="currentColor" strokeWidth="2"/></svg>;
}
