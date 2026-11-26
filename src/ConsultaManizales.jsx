import { useEffect, useMemo, useState } from 'react'
import { useEntidad } from './panel/hooks/useEntidad'
import { Cargando, AvisoError, Vacio } from './components/Estado'
import EstadoTag from './components/EstadoTag'
import EstadoStepper from './components/EstadoStepper'
import { formatearFecha } from './utils/formato'
import styles from './ConsultaManizales.module.css'

// Solo se muestran estos estados a externos; el resto (No iniciada, Cancelada) se oculta.
const ESTADOS_PUBLICOS = ['En proceso', 'Implementada']
const FILTROS_ESTADO = ['todos', ...ESTADOS_PUBLICOS]

function Chevron({ abierto }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className={abierto ? styles.chevronAbierto : styles.chevron}>
      <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// Ya filtradas a estados públicos: todas implementadas → Implementada; si no, En proceso.
function estadoDominante(propias) {
  return propias.every((a) => a.estado === 'Implementada') ? 'Implementada' : 'En proceso'
}

/**
 * Vista pública de solo lectura para un externo: estado de las recomendaciones
 * emitidas a instituciones educativas de Manizales, con sus evidencias. No hay
 * ninguna acción de escritura ni enlaces mágicos — es solo consulta.
 */
export default function ConsultaManizales() {
  const rec = useEntidad('recomendaciones')
  const dest = useEntidad('destinatarios')
  const asig = useEntidad('asignaciones')
  const evid = useEntidad('evidencias')

  const [busqueda, setBusqueda] = useState('')
  const [abiertas, setAbiertas] = useState(() => new Set())
  const [filtroEstado, setFiltroEstado] = useState('todos')

  useEffect(() => {
    const anterior = document.title
    document.title = 'Consulta Manizales'
    return () => { document.title = anterior }
  }, [])

  const asignacionesPorDestinatario = useMemo(() => {
    const mapa = new Map()
    for (const a of asig.datos) {
      const lista = mapa.get(String(a.destinatario_id)) || []
      lista.push(a)
      mapa.set(String(a.destinatario_id), lista)
    }
    return mapa
  }, [asig.datos])

  const evidenciasPorAsignacion = useMemo(() => {
    const mapa = new Map()
    for (const e of evid.datos) {
      const lista = mapa.get(String(e.asignacion_id)) || []
      lista.push(e)
      mapa.set(String(e.asignacion_id), lista)
    }
    return mapa
  }, [evid.datos])

  const mapaRec = useMemo(() => new Map(rec.datos.map((r) => [String(r.id), r])), [rec.datos])

  const instituciones = useMemo(() => {
    return dest.datos
      .filter((d) => d.tipo === 'institucion_educativa' && d.municipio === 'Manizales')
      .map((d) => {
        const asignaciones = (asignacionesPorDestinatario.get(String(d.id)) || [])
          .map((a) => ({ ...a, recomendacion: mapaRec.get(String(a.recomendacion_id)) }))
          .filter((a) => a.recomendacion && ESTADOS_PUBLICOS.includes(a.estado))
          .sort((a, b) => Number(b.recomendacion_id) - Number(a.recomendacion_id))
        return { ...d, asignaciones }
      })
      .filter((d) => d.asignaciones.length > 0)
  }, [dest.datos, asignacionesPorDestinatario, mapaRec])

  const filtradas = useMemo(() => {
    let lista = instituciones
    if (filtroEstado !== 'todos') {
      lista = lista
        .map((d) => ({ ...d, asignaciones: d.asignaciones.filter((a) => a.estado === filtroEstado) }))
        .filter((d) => d.asignaciones.length > 0)
    }
    if (busqueda.trim()) {
      const q = busqueda.trim().toLowerCase()
      lista = lista.filter((d) => d.nombre.toLowerCase().includes(q))
    }
    return [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [instituciones, busqueda, filtroEstado])

  const totales = useMemo(() => {
    const todas = instituciones.flatMap((d) => d.asignaciones)
    return {
      instituciones: instituciones.length,
      enProceso: todas.filter((a) => a.estado === 'En proceso').length,
      implementadas: todas.filter((a) => a.estado === 'Implementada').length,
    }
  }, [instituciones])

  function alternar(id) {
    setAbiertas((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const cargando = rec.cargando || dest.cargando || asig.cargando || evid.cargando
  if (cargando) return <Cargando texto="Cargando…" />
  if (rec.error) return <AvisoError mensaje={rec.error} onReintentar={rec.recargar} />

  return (
    <div className={styles.shell}>
      <div className={styles.head}>
        <div>
          <h1 className={styles.titulo}>Recomendaciones — Instituciones educativas de Manizales</h1>
          <p className={styles.desc}>
            Estado de implementación de las recomendaciones del Comité Académico para cada institución
            educativa de Manizales, con las evidencias cargadas por cada una.
          </p>
        </div>
      </div>

      <div className={styles.resumen}>
        <div className={styles.kpi}><b>{totales.instituciones}</b><span>Instituciones</span></div>
        <div className={`${styles.kpi} ${styles.kpiProceso}`}><b>{totales.enProceso}</b><span>En proceso</span></div>
        <div className={`${styles.kpi} ${styles.kpiImpl}`}><b>{totales.implementadas}</b><span>Implementadas</span></div>
      </div>

      <div className={styles.filtros}>
        {FILTROS_ESTADO.map((f) => (
          <button
            key={f}
            type="button"
            className={filtroEstado === f ? styles.activo : ''}
            onClick={() => setFiltroEstado(f)}
          >
            {f === 'todos' ? 'Todos' : f}
          </button>
        ))}
      </div>

      <input
        type="search"
        placeholder="Buscar institución…"
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        className={styles.buscador}
        aria-label="Buscar institución"
      />

      {filtradas.length === 0 && <Vacio texto="No hay recomendaciones en proceso o implementadas que coincidan con la búsqueda." />}

      <div className={styles.libreta}>
        {filtradas.map((d) => {
          const dominante = estadoDominante(d.asignaciones)
          const abierta = abiertas.has(d.id)
          return (
            <div key={d.id} className={styles.ficha} data-estado={dominante}>
              <button type="button" className={styles.fichaHead} onClick={() => alternar(d.id)} aria-expanded={abierta}>
                <span className={styles.destNombre}>{d.nombre}</span>
                <span className={styles.headRight}>
                  <span className={styles.nRec}>{d.asignaciones.length} recomendación{d.asignaciones.length > 1 ? 'es' : ''}</span>
                  <EstadoStepper estado={dominante} />
                  <EstadoTag estado={dominante} />
                  <Chevron abierto={abierta} />
                </span>
              </button>

              {abierta && (
                <div className={styles.fichaBody}>
                  {d.asignaciones.map((a) => {
                    const r = a.recomendacion
                    const evidencias = evidenciasPorAsignacion.get(String(a.id)) || []
                    return (
                      <div key={a.id} className={styles.recCard} data-estado={a.estado}>
                        <div className={styles.recCardHead}>
                          <span className={styles.tipoChip} data-tipo={r.tipo}>{r.tipo}</span>
                          <span className={styles.prioridad} data-prioridad={r.prioridad}>{r.prioridad}</span>
                          <span className={styles.recCardMeta}>
                            <EstadoStepper estado={a.estado} />
                            <EstadoTag estado={a.estado} />
                          </span>
                        </div>
                        <p className={styles.texto}>{r.recomendacion}</p>
                        {r.evidencia_esperada && <p className={styles.hallazgo}><b>Evidencia esperada:</b> {r.evidencia_esperada}</p>}
                        <div className={styles.fechas}>
                          {r.fecha_inicio && <span>Inicio: {formatearFecha(r.fecha_inicio)}</span>}
                          {r.fecha_estimada && <span>Estimada: {formatearFecha(r.fecha_estimada)}</span>}
                          </div>
                        <div className={styles.progreso} aria-label={`Avance ${a.porcentaje || 0}%`}>
                          <div className={styles.barra}><span style={{ width: `${Math.min(100, Number(a.porcentaje) || 0)}%` }} /></div>
                          <span className="font-mono">{a.porcentaje || 0}%</span>
                        </div>
                        {a.observaciones && <p className={styles.hallazgo}><b>Observaciones:</b> {a.observaciones}</p>}

                        <div className={styles.evidencias}>
                          <span className={styles.evidenciasTitulo}>
                            Evidencias {evidencias.length > 0 ? `(${evidencias.length})` : ''}
                          </span>
                          {evidencias.length === 0 ? (
                            <p className={styles.sinEvidencias}>Sin evidencias cargadas todavía.</p>
                          ) : (
                            <ul className={styles.listaEvidencias}>
                              {evidencias.map((ev) => (
                                <li key={ev.id}>
                                  <a href={ev.url} target="_blank" rel="noreferrer">{ev.titulo || ev.url}</a>
                                  {ev.fecha && <span className={styles.evFecha}>{formatearFecha(ev.fecha)}</span>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
