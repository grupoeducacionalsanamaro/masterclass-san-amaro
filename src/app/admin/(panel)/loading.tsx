/** Se muestra al instante al navegar dentro del panel, mientras llegan los datos de la página. */
export default function Cargando() {
  return (
    <div aria-busy="true" aria-live="polite" role="status">
      <span className="solo-lectores" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        Cargando…
      </span>
      <div className="sk" style={{ width: 'min(360px, 60%)', height: 38, marginBottom: 12 }} />
      <div className="sk" style={{ width: 'min(520px, 80%)', height: 18, marginBottom: 28 }} />
      <div className="kpis" style={{ marginBottom: 22 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="card sk" style={{ height: 112 }} />
        ))}
      </div>
      <div className="card sk" style={{ height: 280 }} />
    </div>
  )
}
