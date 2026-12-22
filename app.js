// ==========================================
// 1. CONSTANTES Y ESTADO GLOBAL
// ==========================================
const CLAVES_STORAGE = {
    MOVIMIENTOS: 'misFinanzasPro',
    CORTES: 'misCortesPro',
    DEUDAS: 'misDeudasPro',
    FAVORITOS: 'misFavsPro',
    CONFIG: 'misConfigPro',
    TEMA: 'temaApp'
};

const MAX_FAVORITOS = 4;
const FECHA_HOY_ISO = new Date().toISOString().slice(0, 10);

let movimientos = obtenerDeStorage(CLAVES_STORAGE.MOVIMIENTOS, []);
let cortes = obtenerDeStorage(CLAVES_STORAGE.CORTES, []);
let favoritos = obtenerDeStorage(CLAVES_STORAGE.FAVORITOS, []);
let configuracionApp = obtenerDeStorage(CLAVES_STORAGE.CONFIG, {
    sueldoMonto: 0,
    sueldoTipo: 'fijo',
    sueldoFrec: 'Mensual',
    sueldoFecha: FECHA_HOY_ISO,
    ultimoSueldoAuto: '',
    corteFrec: 'Mensual',
    corteFecha: FECHA_HOY_ISO,
    corteArrastre: 'mantener',
    fechaInicioPeriodo: '',
    saldoInicialPeriodo: 0,
    metaAhorro: 500000
});

let estadoUI = {
    ordenDescendente: true,
    idEditando: null,
    filtroActivo: null,
    categoriaActual: '📦 Otros',
    textoAutocompletado: '',
    chartFlujo: null,
    chartCategorias: null
};

// ==========================================
// 2. UTILIDADES REUTILIZABLES (DRY)
// ==========================================
function obtenerDeStorage(clave, valorPorDefecto) {
    const datos = localStorage.getItem(clave);
    return datos ? JSON.parse(datos) : valorPorDefecto;
}

function guardarEnStorage(clave, valor) {
    localStorage.setItem(clave, JSON.stringify(valor));
}

function formatearMoneda(monto) {
    return `$${Number(monto || 0).toLocaleString()}`;
}

function obtenerElemento(id) {
    return document.getElementById(id);
}

function calcularTotales(listaMovimientos) {
    return listaMovimientos.reduce((acumulado, mov) => {
        if (mov.tipo === 'ganancia') acumulado.ganado += mov.monto;
        else if (mov.tipo === 'deuda') acumulado.deudas += mov.monto;
        else acumulado.gastado += mov.monto;

        acumulado.neto = acumulado.ganado - acumulado.gastado - acumulado.deudas;
        return acumulado;
    }, { ganado: 0, gastado: 0, deudas: 0, neto: 0 });
}

// ==========================================
// 3. TEMA Y NAVEGACIÓN DE VISTAS
// ==========================================
function inicializarTema() {
    if (localStorage.getItem(CLAVES_STORAGE.TEMA) !== 'claro') return;
    document.body.classList.add('tema-claro');
    obtenerElemento('btnTema').innerText = '🌙';
}

function alternarTema() {
    const esClaro = document.body.classList.toggle('tema-claro');
    localStorage.setItem(CLAVES_STORAGE.TEMA, esClaro ? 'claro' : 'oscuro');
    obtenerElemento('btnTema').innerText = esClaro ? '🌙' : '☀️';

    if (obtenerElemento('vista-graficas').classList.contains('activa')) {
        renderizarGraficas();
    }
}

function alternarAjustes() {
    const vistaConfig = obtenerElemento('vista-config');
    if (vistaConfig.classList.contains('activa')) {
        cambiarVista('gestion');
    } else {
        cambiarVista('config');
    }
}

function cambiarVista(nombreVista) {
    estadoUI.idEditando = null;

    document.querySelectorAll('.vista').forEach(vista => vista.classList.remove('activa'));
    document.querySelectorAll('.nav-btn').forEach(boton => boton.classList.remove('activo'));

    obtenerElemento(`vista-${nombreVista}`).classList.add('activa');
    const pestanaActiva = obtenerElemento(`tab-${nombreVista}`);
    if (pestanaActiva) pestanaActiva.classList.add('activo');

    const btnConfig = obtenerElemento('btnConfig');
    if (btnConfig) {
        btnConfig.innerText = nombreVista === 'config' ? '← Volver' : '⚙️ Ajustes';
    }
    const accionesPorVista = {
        control: renderizarControl,
        gestion: renderizarFavoritos,
        graficas: () => {
            renderizarGraficas();
            renderizarCortes();
        },
        config: renderizarDeudas
    };
    if (accionesPorVista[nombreVista]) {
        accionesPorVista[nombreVista]();
    }
}
// ==========================================
// 4. GESTIÓN DE MOVIMIENTOS Y FORMULARIO
// ==========================================
function seleccionarCategoria(categoria, botonSeleccionado) {
    estadoUI.categoriaActual = categoria;
    document.querySelectorAll('.chip').forEach(chip => chip.classList.remove('activo'));
    botonSeleccionado.classList.add('activo');

    const inputDescripcion = obtenerElemento('descripcion');
    const nombreCategoriaLimpio = categoria.replace(/^[^\s]+\s/, '');

    // Autocompleta solo si el usuario no ha escrito un concepto personalizado
    const puedeAutocompletar = !inputDescripcion.value.trim() || 
                               inputDescripcion.value.trim() === estadoUI.textoAutocompletado;
    if (!puedeAutocompletar) return;

    inputDescripcion.value = nombreCategoriaLimpio;
    estadoUI.textoAutocompletado = nombreCategoriaLimpio;
}

function alternarSelectorFecha() {
    obtenerElemento('fecha').classList.toggle('oculto');
}
function alternarTipoIngreso() {
    const esVariable = obtenerElemento('cfgSueldoTipo').value === 'variable';
    const bloqueFijo = obtenerElemento('bloqueIngresoFijo');
    const msgVariable = obtenerElemento('msgIngresoVariable');

    if (bloqueFijo) bloqueFijo.classList.toggle('oculto', esVariable);
    if (msgVariable) msgVariable.classList.toggle('oculto', !esVariable);
}
function actualizarEtiquetaFecha() {
    const fechaSeleccionada = obtenerElemento('fecha').value;
    obtenerElemento('btnToggleFecha').innerText = `📅 Fecha elegida: ${fechaSeleccionada} (Editar)`;
}

function limpiarFormularioMovimiento() {
    obtenerElemento('monto').value = '';
    obtenerElemento('descripcion').value = '';
    estadoUI.textoAutocompletado = '';

    const inputFecha = obtenerElemento('fecha');
    inputFecha.valueAsDate = new Date();
    inputFecha.classList.add('oculto');
    obtenerElemento('btnToggleFecha').innerText = '📅 Fecha: Hoy (Toca para editar)';
}

function agregarMovimiento(tipo) {
    const monto = parseFloat(obtenerElemento('monto').value);
    const descripcion = obtenerElemento('descripcion').value.trim();
    const fecha = obtenerElemento('fecha').value;

    if (!monto || monto <= 0 || !descripcion || !fecha) {
        alert('Completa el monto y el concepto.');
        return;
    }

    movimientos.push({
        id: Date.now(),
        tipo,
        monto,
        descripcion,
        categoria: estadoUI.categoriaActual,
        fecha
    });

    guardarEnStorage(CLAVES_STORAGE.MOVIMIENTOS, movimientos);
    limpiarFormularioMovimiento();
    obtenerElemento('bannerRecordatorio')?.remove();
    cambiarVista('control');
}

// ==========================================
// 5. FAVORITOS (ACCESOS RÁPIDOS)
// ==========================================
function esMovimientoFavorito(movimiento) {
    return favoritos.some(fav => fav.descripcion === movimiento.descripcion && fav.monto === movimiento.monto);
}

function toggleFavorito(idMovimiento) {
    const movimiento = movimientos.find(m => m.id === idMovimiento);
    if (!movimiento) return;

    const indiceExistente = favoritos.findIndex(
        fav => fav.descripcion === movimiento.descripcion && fav.monto === movimiento.monto
    );

    if (indiceExistente !== -1) {
        favoritos.splice(indiceExistente, 1);
    } else {
        if (favoritos.length >= MAX_FAVORITOS) favoritos.shift();
        favoritos.push({
            descripcion: movimiento.descripcion,
            monto: movimiento.monto,
            categoria: movimiento.categoria || '📦 Otros'
        });
    }

    guardarEnStorage(CLAVES_STORAGE.FAVORITOS, favoritos);
    renderizarControl();
}
function aplicarFavoritoAlFormulario(favorito) {
    obtenerElemento('monto').value = favorito.monto;
    obtenerElemento('descripcion').value = favorito.descripcion;
    estadoUI.textoAutocompletado = favorito.descripcion;
    estadoUI.categoriaActual = favorito.categoria;
}

function renderizarFavoritos() {
    const contenedor = obtenerElemento('contenedorFavoritos');
    contenedor.innerHTML = '';

    if (favoritos.length === 0) {
        contenedor.innerHTML = '<small style="color:var(--texto-sec); grid-column:1/3;">Marca ☆ en tu historial para guardar favoritos aquí.</small>';
        return;
    }

    favoritos.forEach(favorito => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'btn-fav';
        boton.innerText = `${favorito.descripcion} (${formatearMoneda(favorito.monto)})`;
        boton.onclick = () => aplicarFavoritoAlFormulario(favorito);
        contenedor.appendChild(boton);
    });
}

// ==========================================
// 6. EDICIÓN, ELIMINACIÓN Y FILTROS DE HISTORIAL
// ==========================================
function cambiarOrden() {
    estadoUI.ordenDescendente = !estadoUI.ordenDescendente;
    obtenerElemento('btnOrden').innerText = estadoUI.ordenDescendente ? '↓ Más recientes' : '↑ Más antiguos';
    renderizarControl();
}

function activarEdicion(id) {
    estadoUI.idEditando = id;
    renderizarControl();
}

function cancelarEdicion() {
    estadoUI.idEditando = null;
    renderizarControl();
}

function confirmarEdicion(id) {
    const nuevaDescripcion = obtenerElemento(`edit-desc-${id}`).value.trim();
    const nuevoMonto = parseFloat(obtenerElemento(`edit-monto-${id}`).value);
    const nuevaFecha = obtenerElemento(`edit-fecha-${id}`).value;
    const nuevoTipo = obtenerElemento(`edit-tipo-${id}`).value;

    if (!nuevaDescripcion || !nuevoMonto || nuevoMonto <= 0 || !nuevaFecha) {
        alert('Verifica que los datos sean válidos.');
        return;
    }

    const indice = movimientos.findIndex(m => m.id === id);
    if (indice === -1) return;

    movimientos[indice] = {
        ...movimientos[indice],
        descripcion: nuevaDescripcion,
        monto: nuevoMonto,
        fecha: nuevaFecha,
        tipo: nuevoTipo
    };

    guardarEnStorage(CLAVES_STORAGE.MOVIMIENTOS, movimientos);
    estadoUI.idEditando = null;
    renderizarControl();
}

function eliminarMovimiento(id) {
    if (!confirm('¿Eliminar este movimiento?')) return;

    movimientos = movimientos.filter(m => m.id !== id);
    guardarEnStorage(CLAVES_STORAGE.MOVIMIENTOS, movimientos);

    if (estadoUI.idEditando === id) estadoUI.idEditando = null;
    renderizarControl();
}

function filtrarPorFechas() {
    const inicio = obtenerElemento('fechaInicio').value;
    const fin = obtenerElemento('fechaFin').value;

    if (!inicio || !fin) {
        alert('Selecciona ambas fechas.');
        return;
    }

    estadoUI.filtroActivo = { inicio, fin };
    renderizarControl();
}

function resetearFiltro() {
    estadoUI.filtroActivo = null;
    obtenerElemento('fechaInicio').value = '';
    obtenerElemento('fechaFin').value = '';
    renderizarControl();
}

// ==========================================
// 7. RENDERIZADO DE VISTA CONTROL (DIVIDIDO)
// ==========================================
function obtenerMovimientosFiltradosYOrdenados() {
    let lista = [...movimientos];

    if (estadoUI.filtroActivo) {
        const { inicio, fin } = estadoUI.filtroActivo;
        lista = lista.filter(m => m.fecha >= inicio && m.fecha <= fin);
    }

    return lista.sort((a, b) => {
        const diferenciaFecha = new Date(b.fecha) - new Date(a.fecha);
        return estadoUI.ordenDescendente
            ? (diferenciaFecha || b.id - a.id)
            : (-diferenciaFecha || a.id - b.id);
    });
}

function actualizarTarjetaBalance(listaFiltrada) {
    const badgeFiltro = obtenerElemento('badgeFiltro');
    const elementoSaldo = obtenerElemento('saldoTotal');

    if (estadoUI.filtroActivo) {
        const totalesFiltro = calcularTotales(listaFiltrada);
        elementoSaldo.innerText = formatearMoneda(totalesFiltro.neto);
        badgeFiltro.classList.remove('oculto');
        return;
    }

    const movimientosPeriodoActual = configuracionApp.fechaInicioPeriodo
        ? movimientos.filter(m => m.fecha >= configuracionApp.fechaInicioPeriodo || m.esBaseInicial || m.idDeudaOrigen)
        : movimientos;

    const totalesPeriodo = calcularTotales(movimientosPeriodoActual);
    const tieneMovBase = movimientosPeriodoActual.some(m => m.esBaseInicial);
    const extraBase = tieneMovBase ? 0 : Number(configuracionApp.saldoInicialPeriodo || 0);
    const saldoReal = totalesPeriodo.neto + extraBase;

    elementoSaldo.innerText = formatearMoneda(saldoReal);
    badgeFiltro.classList.add('oculto');
}

function crearHtmlFormularioEdicion(movimiento) {
    if (estadoUI.idEditando !== movimiento.id) return '';

    return `
        <div class="caja-edicion">
            <input type="text" id="edit-desc-${movimiento.id}" value="${movimiento.descripcion}">
            <div class="fila-doble">
                <input type="number" id="edit-monto-${movimiento.id}" value="${movimiento.monto}">
                <input type="date" id="edit-fecha-${movimiento.id}" value="${movimiento.fecha}">
            </div>
            <select id="edit-tipo-${movimiento.id}">
                <option value="ganancia" ${movimiento.tipo === 'ganancia' ? 'selected' : ''}>Ganancia</option>
                <option value="deuda" ${movimiento.tipo === 'deuda' ? 'selected' : ''}>Deuda</option>
                <option value="gasto" ${movimiento.tipo === 'gasto' ? 'selected' : ''}>Gasto</option>
            </select>
            <div class="botones-confirmar">
                <button class="btn btn-confirmar" onclick="confirmarEdicion(${movimiento.id})">✅ Confirmar</button>
                <button class="btn btn-cancelar" onclick="cancelarEdicion()">✕</button>
            </div>
        </div>`;
}

function crearElementoListaMovimiento(movimiento) {
    const signo = movimiento.tipo === 'ganancia' ? '+' : '-';
    const montoFormateado = `${signo}${formatearMoneda(movimiento.monto)}`;
    const etiquetaCategoria = movimiento.categoria ? ` • ${movimiento.categoria}` : '';
    const iconoFavorito = esMovimientoFavorito(movimiento) ? '★' : '☆';

    const li = document.createElement('li');
    li.innerHTML = `
        <div class="item-fila">
            <div class="info-mov">
                <strong>${movimiento.descripcion}</strong>
                <small>${movimiento.fecha}${etiquetaCategoria}</small>
            </div>
            <div class="derecha-mov">
                <span class="monto-${movimiento.tipo}">${montoFormateado}</span>
                <button class="btn-mini btn-estrella" onclick="toggleFavorito(${movimiento.id})">${iconoFavorito}</button>
                <button class="btn-mini btn-editar" onclick="activarEdicion(${movimiento.id})">✏️</button>
                <button class="btn-mini btn-borrar" onclick="eliminarMovimiento(${movimiento.id})">✕</button>
            </div>
        </div>
        ${crearHtmlFormularioEdicion(movimiento)}
    `;
    return li;
}

function renderizarControl() {
    const listaHistorial = obtenerElemento('listaControl');
    listaHistorial.innerHTML = '';

    const movimientosVisibles = obtenerMovimientosFiltradosYOrdenados();
    actualizarTarjetaBalance(movimientosVisibles);

    movimientosVisibles.forEach(movimiento => {
        listaHistorial.appendChild(crearElementoListaMovimiento(movimiento));
    });
}
// ==========================================
// 8. GRÁFICAS, KPI Y META DE AHORRO
// ==========================================
function editarMetaAhorro() {
    const entradaUsuario = prompt('Ingresa tu meta de ahorro mensual ($):', configuracionApp.metaAhorro || 0);
    if (entradaUsuario === null) return;

    const nuevaMeta = parseFloat(entradaUsuario);
    if (isNaN(nuevaMeta) || nuevaMeta < 0) {
        alert('Ingresa un valor numérico válido.');
        return;
    }

    configuracionApp.metaAhorro = nuevaMeta;
    guardarEnStorage(CLAVES_STORAGE.CONFIG, configuracionApp);
    renderizarGraficas();
}

function actualizarBarraMetaAhorro(ahorroNetoMes) {
    const meta = configuracionApp.metaAhorro || 0;
    obtenerElemento('textoMeta').innerText = `Meta: ${formatearMoneda(meta)} (Actual: ${formatearMoneda(ahorroNetoMes)})`;

    if (meta <= 0) {
        obtenerElemento('barraMeta').style.width = '0%';
        obtenerElemento('termometroSalud').innerText = 'Define una meta para medir tu progreso.';
        return;
    }

    const porcentaje = Math.max(0, Math.min(100, Math.round((ahorroNetoMes / meta) * 100)));
    obtenerElemento('barraMeta').style.width = `${porcentaje}%`;
    obtenerElemento('termometroSalud').innerText = ahorroNetoMes >= meta
        ? '🎉 ¡Meta mensual alcanzada!'
        : `Llevas el ${porcentaje}% de tu objetivo mensual.`;
}

function dibujarPastelNativo(idCanvas, valores, colores) {
    const canvas = obtenerElemento(idCanvas);
    if (!canvas) return;
    canvas.width = 210;
    canvas.height = 210;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 210, 210);

    const total = valores.reduce((acc, v) => acc + v, 0);
    if (total <= 0) {
        ctx.beginPath();
        ctx.arc(105, 105, 85, 0, Math.PI * 2);
        ctx.fillStyle = '#334155';
        ctx.fill();
        return;
    }

    let anguloInicio = -Math.PI / 2;
    valores.forEach((valor, i) => {
        if (valor <= 0) return;
        const porcion = (valor / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(105, 105);
        ctx.arc(105, 105, 85, anguloInicio, anguloInicio + porcion);
        ctx.closePath();
        ctx.fillStyle = colores[i % colores.length];
        ctx.fill();
        anguloInicio += porcion;
    });
}

function dibujarGraficaFlujo(totales) {
    const valores = [totales.ganado, totales.gastado, totales.deudas];
    const colores = ['#10b981', '#ef4444', '#f59e0b'];
    dibujarPastelNativo('graficaFlujo', valores, colores);

    const msgFlujo = obtenerElemento('mensajeFlujo');
    if (msgFlujo) {
        const salidas = totales.gastado + totales.deudas;
        const pct = totales.ganado > 0 ? Math.round((salidas / totales.ganado) * 100) : 0;
        msgFlujo.innerHTML = `
            <span style="color:#10b981;">● Ingresos</span> &nbsp;
            <span style="color:#ef4444;">● Gastos</span> &nbsp;
            <span style="color:#f59e0b;">● Deudas</span><br>
            Has utilizado el <strong>${pct}%</strong> de tus ingresos este mes.
        `;
    }
}

function dibujarGraficaCategorias(movimientosMes) {
    const gastosPorCategoria = {};
    movimientosMes
        .filter(m => m.tipo !== 'ganancia')
        .forEach(m => {
            const cat = m.categoria || '📦 Otros';
            gastosPorCategoria[cat] = (gastosPorCategoria[cat] || 0) + m.monto;
        });

    const etiquetas = Object.keys(gastosPorCategoria);
    const valores = Object.values(gastosPorCategoria);
    const colores = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#38bdf8', '#8b5cf6', '#ef4444', '#64748b'];

    dibujarPastelNativo('graficaCategorias', valores, colores);

    const divDet = obtenerElemento('detalleCategorias');
    if (divDet) {
        const totalSalidas = valores.reduce((acc, v) => acc + v, 0);
        divDet.innerHTML = etiquetas.length
            ? etiquetas.map((cat, i) => {
                const pct = totalSalidas > 0 ? Math.round((gastosPorCategoria[cat] / totalSalidas) * 100) : 0;
                const color = colores[i % colores.length];
                return `<div style="display:flex; justify-content:space-between; padding:4px 0; font-size:12px;">
                    <span><strong style="color:${color};">●</strong> ${cat}</span>
                    <strong>${formatearMoneda(gastosPorCategoria[cat])} (${pct}%)</strong>
                </div>`;
            }).join('')
            : '<small style="color:var(--texto-sec);">Sin gastos registrados este mes.</small>';
    }
}
function renderizarGraficas() {
    const mesSeleccionado = obtenerElemento('mesReporte').value || FECHA_HOY_ISO.slice(0, 7);
    const movimientosDelMes = movimientos.filter(m => m.fecha.startsWith(mesSeleccionado));
    const totales = calcularTotales(movimientosDelMes);

    obtenerElemento('kpiGanado').innerText = formatearMoneda(totales.ganado);
    obtenerElemento('kpiGastado').innerText = formatearMoneda(totales.gastado);
    obtenerElemento('kpiDeuda').innerText = formatearMoneda(totales.deudas);
    obtenerElemento('kpiNeto').innerText = formatearMoneda(totales.neto);

    actualizarBarraMetaAhorro(totales.neto);
    dibujarGraficaFlujo(totales);
    dibujarGraficaCategorias(movimientosDelMes);
}

// ==========================================
// 9. SUELDO RECURRENTE Y CIERRE DE PERIODO
// ==========================================

function guardarSaldoBase() {
    const montoBase = parseFloat(obtenerElemento('cfgSaldoInicial').value);

    if (isNaN(montoBase) || montoBase < 0) {
        alert('Ingresa un monto base válido.');
        return;
    }

    configuracionApp.saldoInicialPeriodo = montoBase;
    guardarEnStorage(CLAVES_STORAGE.CONFIG, configuracionApp);

    movimientos = movimientos.filter(m => !m.esBaseInicial);

    if (montoBase > 0) {
        movimientos.unshift({
            id: Date.now(),
            tipo: 'ganancia',
            monto: montoBase,
            descripcion: '💰 Saldo Base / Monto Inicial',
            categoria: '💼 Trabajo/Ventas',
            fecha: FECHA_HOY_ISO,
            esBaseInicial: true
        });
    }

    guardarEnStorage(CLAVES_STORAGE.MOVIMIENTOS, movimientos);
    renderizarControl();
    alert('Saldo base guardado y actualizado en Control.');
}

function guardarConfiguracionSueldo() {
    configuracionApp.sueldoMonto = parseFloat(obtenerElemento('cfgSueldoMonto').value) || 0;
    configuracionApp.sueldoFrec = obtenerElemento('cfgSueldoFrec').value;
    configuracionApp.sueldoFecha = obtenerElemento('cfgSueldoFecha').value || FECHA_HOY_ISO;
    configuracionApp.corteArrastre = obtenerElemento('cfgCorteArrastre').value;

    guardarEnStorage(CLAVES_STORAGE.CONFIG, configuracionApp);
    alert('Configuración guardada correctamente.');
}

function registrarSueldoAhora() {
    const monto = parseFloat(obtenerElemento('cfgSueldoMonto').value) || configuracionApp.sueldoMonto;
    if (!monto || monto <= 0) {
        alert('Configura un monto de sueldo válido primero.');
        return;
    }

    movimientos.push({
        id: Date.now(),
        tipo: 'ganancia',
        monto,
        descripcion: `Sueldo (${configuracionApp.sueldoFrec})`,
        categoria: '💼 Trabajo/Ventas',
        fecha: FECHA_HOY_ISO
    });

    guardarEnStorage(CLAVES_STORAGE.MOVIMIENTOS, movimientos);
    alert('Sueldo registrado en tus movimientos.');
    cambiarVista('control');
}

function ejecutarCierrePeriodo(esAutomatico = false) {
    if (!esAutomatico && !confirm('¿Ejecutar el corte de periodo ahora?')) return;

    const movimientosPeriodo = configuracionApp.fechaInicioPeriodo
        ? movimientos.filter(m => m.fecha >= configuracionApp.fechaInicioPeriodo)
        : movimientos;

    const totales = calcularTotales(movimientosPeriodo);
    const saldoFinal = totales.neto + (configuracionApp.saldoInicialPeriodo || 0);
    const modoArrastre = obtenerElemento('cfgCorteArrastre').value || configuracionApp.corteArrastre;

    cortes.unshift({
        id: Date.now(),
        fecha: FECHA_HOY_ISO,
        frecuencia: configuracionApp.sueldoFrec,
        ganado: totales.ganado,
        gastado: totales.gastado,
        deudas: totales.deudas,
        saldoFinal
    });

    configuracionApp.fechaInicioPeriodo = FECHA_HOY_ISO;
    configuracionApp.saldoInicialPeriodo = modoArrastre === 'mantener' ? saldoFinal : 0;
    configuracionApp.corteArrastre = modoArrastre;

    guardarEnStorage(CLAVES_STORAGE.CORTES, cortes);
    guardarEnStorage(CLAVES_STORAGE.CONFIG, configuracionApp);

    if (!esAutomatico) {
        renderizarCortes();
        alert('Corte ejecutado exitosamente.');
    }
}

let idCorteEditando = null;

function activarEdicionCorte(id) {
    idCorteEditando = id;
    renderizarCortes();
}

function cancelarEdicionCorte() {
    idCorteEditando = null;
    renderizarCortes();
}

function confirmarEdicionCorte(id) {
    const nuevaFecha = obtenerElemento(`edit-corte-fecha-${id}`).value;
    const nuevoSaldo = parseFloat(obtenerElemento(`edit-corte-saldo-${id}`).value);

    if (!nuevaFecha || isNaN(nuevoSaldo)) {
        alert('Verifica la fecha y el saldo final.');
        return;
    }

    const idx = cortes.findIndex(c => c.id === id);
    if (idx !== -1) {
        cortes[idx] = { ...cortes[idx], fecha: nuevaFecha, saldoFinal: nuevoSaldo };
        guardarEnStorage(CLAVES_STORAGE.CORTES, cortes);
    }

    idCorteEditando = null;
    renderizarCortes();
}

function eliminarCorte(id) {
    if (!confirm('¿Eliminar este registro de corte?')) return;
    cortes = cortes.filter(c => c.id !== id);
    guardarEnStorage(CLAVES_STORAGE.CORTES, cortes);
    if (idCorteEditando === id) idCorteEditando = null;
    renderizarCortes();
}

function crearHtmlEdicionCorte(corte) {
    if (idCorteEditando !== corte.id) return '';

    return `
        <div class="caja-edicion">
            <div class="fila-doble">
                <input type="date" id="edit-corte-fecha-${corte.id}" value="${corte.fecha}">
                <input type="number" id="edit-corte-saldo-${corte.id}" value="${corte.saldoFinal}">
            </div>
            <div class="botones-confirmar">
                <button class="btn btn-confirmar" onclick="confirmarEdicionCorte(${corte.id})">✅ Confirmar</button>
                <button class="btn btn-cancelar" onclick="cancelarEdicionCorte()">✕</button>
            </div>
        </div>`;
}

function renderizarCortes() {
    const listaCortes = obtenerElemento('listaCortes');
    listaCortes.innerHTML = '';

    if (cortes.length === 0) {
        listaCortes.innerHTML = '<li><small style="color:var(--texto-sec);">Aún no hay cortes registrados.</small></li>';
        return;
    }

    cortes.forEach(corte => {
        const li = document.createElement('li');
        li.innerHTML = `
            <div class="item-fila">
                <div class="info-mov">
                    <strong>Corte ${corte.frecuencia} (${corte.fecha})</strong>
                    <small>Ganado: ${formatearMoneda(corte.ganado)} • Salidas: ${formatearMoneda(corte.gastado + corte.deudas)}</small>
                </div>
                <div class="derecha-mov">
                    <strong class="monto-ganancia">${formatearMoneda(corte.saldoFinal)}</strong>
                    <button class="btn-mini btn-editar" onclick="activarEdicionCorte(${corte.id})">✏️</button>
                    <button class="btn-mini btn-borrar" onclick="eliminarCorte(${corte.id})">✕</button>
                </div>
            </div>
            ${crearHtmlEdicionCorte(corte)}
        `;
        listaCortes.appendChild(li);
    });
}
function verificarAutomatizaciones() {
    procesarCobroDeudasPendientes();

    const debeEjecutarSueldoAuto = configuracionApp.sueldoMonto > 0 &&
        configuracionApp.sueldoFecha <= FECHA_HOY_ISO &&
        configuracionApp.ultimoSueldoAuto !== configuracionApp.sueldoFecha;

    if (debeEjecutarSueldoAuto) {
        ejecutarCierrePeriodo(true);
        movimientos.push({
            id: Date.now(),
            tipo: 'ganancia',
            monto: Number(configuracionApp.sueldoMonto),
            descripcion: `Sueldo (${configuracionApp.sueldoFrec})`,
            categoria: '💼 Trabajo/Ventas',
            fecha: configuracionApp.sueldoFecha
        });
        configuracionApp.ultimoSueldoAuto = configuracionApp.sueldoFecha;
        guardarEnStorage(CLAVES_STORAGE.MOVIMIENTOS, movimientos);
        guardarEnStorage(CLAVES_STORAGE.CONFIG, configuracionApp);
    }

    obtenerElemento('cfgSueldoMonto').value = configuracionApp.sueldoMonto || '';
    obtenerElemento('cfgSueldoFrec').value = configuracionApp.sueldoFrec;
    obtenerElemento('cfgSueldoFecha').value = configuracionApp.sueldoFecha;
    obtenerElemento('cfgCorteArrastre').value = configuracionApp.corteArrastre;
    if (obtenerElemento('cfgSaldoInicial')) {
        obtenerElemento('cfgSaldoInicial').value = configuracionApp.saldoInicialPeriodo || '';
    }
}

// ==========================================
// 9B. GESTIÓN DE DEUDAS ACTIVAS
// ==========================================
let deudasActivas = obtenerDeStorage('misDeudasPro', []);

let idDeudaEditando = null;

function limpiarFormularioDeuda() {
    idDeudaEditando = null;
    obtenerElemento('deudaNombre').value = '';
    obtenerElemento('deudaMonto').value = '';
    obtenerElemento('deudaCuotas').value = '';
    obtenerElemento('deudaFecha').value = FECHA_HOY_ISO;
    obtenerElemento('btnGuardarDeuda').innerText = '+ Agregar Deuda';
}

function guardarDeuda() {
    const nombre = obtenerElemento('deudaNombre').value.trim();
    const montoTotal = parseFloat(obtenerElemento('deudaMonto').value);
    const cuotas = parseInt(obtenerElemento('deudaCuotas').value, 10) || 1;
    const fechaPago = obtenerElemento('deudaFecha').value || FECHA_HOY_ISO;

    if (!nombre || !montoTotal || montoTotal <= 0) {
        alert('Ingresa el nombre y el monto total de la deuda.');
        return;
    }

    if (idDeudaEditando) {
        const idx = deudasActivas.findIndex(d => d.id === idDeudaEditando);
        if (idx !== -1) {
            deudasActivas[idx] = { id: idDeudaEditando, nombre, montoTotal, cuotas, fechaPago };
        }
    } else {
        deudasActivas.push({ id: Date.now(), nombre, montoTotal, cuotas, fechaPago });
    }

    guardarEnStorage('misDeudasPro', deudasActivas);
    procesarCobroDeudasPendientes();
    limpiarFormularioDeuda();
    renderizarDeudas();
    renderizarControl();
}

function procesarCobroDeudasPendientes() {
    let huboCambios = false;

    deudasActivas.forEach(deuda => {
        const valorCuota = Math.round(deuda.montoTotal / (deuda.cuotas || 1));
        const yaCobradaEstaCuota = movimientos.some(
            m => m.idDeudaOrigen === deuda.id &&
                 (m.fechaVencimiento === deuda.fechaPago || m.fecha === deuda.fechaPago)
        );

        if (deuda.fechaPago <= FECHA_HOY_ISO && !yaCobradaEstaCuota && valorCuota > 0) {
            const etiquetaFecha = deuda.fechaPago < FECHA_HOY_ISO ? ` (Vencía ${deuda.fechaPago})` : '';
            movimientos.push({
                id: Date.now() + Math.floor(Math.random() * 1000),
                tipo: 'deuda',
                monto: valorCuota,
                descripcion: `Cuota deuda: ${deuda.nombre}${etiquetaFecha}`,
                categoria: '📦 Otros',
                fecha: FECHA_HOY_ISO,
                fechaVencimiento: deuda.fechaPago,
                idDeudaOrigen: deuda.id
            });
            huboCambios = true;
        }
    });

    if (huboCambios) {
        guardarEnStorage(CLAVES_STORAGE.MOVIMIENTOS, movimientos);
    }
}

function editarDeuda(id) {
    const deuda = deudasActivas.find(d => d.id === id);
    if (!deuda) return;

    idDeudaEditando = id;
    obtenerElemento('deudaNombre').value = deuda.nombre;
    obtenerElemento('deudaMonto').value = deuda.montoTotal;
    obtenerElemento('deudaCuotas').value = deuda.cuotas;
    obtenerElemento('deudaFecha').value = deuda.fechaPago;
    obtenerElemento('btnGuardarDeuda').innerText = '✅ Actualizar Deuda';
}

function eliminarDeuda(id) {
    if (!confirm('¿Eliminar esta deuda?')) return;
    deudasActivas = deudasActivas.filter(d => d.id !== id);
    guardarEnStorage('misDeudasPro', deudasActivas);
    if (idDeudaEditando === id) limpiarFormularioDeuda();
    renderizarDeudas();
}

function renderizarDeudas() {
    const ul = obtenerElemento('listaDeudasConfig');
    if (!ul) return;
    ul.innerHTML = '';

    if (deudasActivas.length === 0) {
        ul.innerHTML = '<li><small style="color:var(--texto-sec);">No tienes deudas registradas.</small></li>';
        return;
    }

    deudasActivas.forEach(deuda => {
        const valorCuota = Math.round(deuda.montoTotal / deuda.cuotas);
        const li = document.createElement('li');
        li.innerHTML = `
            <div class="item-fila">
                <div class="info-mov">
                    <strong>${deuda.nombre}</strong>
                    <small>Total: ${formatearMoneda(deuda.montoTotal)} • ${deuda.cuotas} cuotas (~${formatearMoneda(valorCuota)}/cuota)</small>
                    <small style="display:block;">📅 Próximo pago: ${deuda.fechaPago}</small>
                </div>
                <div class="derecha-mov">
                    <button class="btn-mini btn-editar" onclick="editarDeuda(${deuda.id})">✏️</button>
                    <button class="btn-mini btn-borrar" onclick="eliminarDeuda(${deuda.id})">✕</button>
                </div>
            </div>
        `;
        ul.appendChild(li);
    });
}
// ==========================================
// 10. EXPORTACIÓN A WHATSAPP E INICIO
// ==========================================
function abrirWhatsAppConMensaje(mensaje) {
    if (navigator.clipboard) navigator.clipboard.writeText(mensaje);
    const base = 'https://whatsapp.com' + '/send?text=';
    window.open(base + encodeURIComponent(mensaje), '_blank');
}

function construirMensajeCorte(corte) {
    return [
        `📊 *Resumen Corte ${corte.frecuencia}*`,
        `📅 Fecha: ${corte.fecha}`,
        `✅ Ganado: ${formatearMoneda(corte.ganado)}`,
        `🔻 Gastado: ${formatearMoneda(corte.gastado)}`,
        `💳 Deudas: ${formatearMoneda(corte.deudas)}`,
        `💰 *Balance Final: ${formatearMoneda(corte.saldoFinal)}*`
    ].join('\n');
}

function construirMensajeMovimientos(tituloPeriodo, listaMovimientos) {
    const totales = calcularTotales(listaMovimientos);
    const top3Salidas = [...listaMovimientos]
        .filter(m => m.tipo !== 'ganancia')
        .sort((a, b) => b.monto - a.monto)
        .slice(0, 3)
        .map((m, idx) => `${idx + 1}. ${m.descripcion}: ${formatearMoneda(m.monto)}`)
        .join('\n') || 'Sin gastos registrados';

    return [
        `📊 *Resumen Mis Finanzas*`,
        `🗓️ *Periodo:* ${tituloPeriodo}`,
        ``,
        `✅ *Total Ganado:* ${formatearMoneda(totales.ganado)}`,
        `🔻 *Total Gastado:* ${formatearMoneda(totales.gastado)}`,
        `💳 *Deudas Pagadas:* ${formatearMoneda(totales.deudas)}`,
        `💰 *Balance Final:* ${formatearMoneda(totales.neto)}`,
        ``,
        `🏆 *Top 3 Salidas:*`,
        top3Salidas
    ].join('\n');
}
function construirMensajeCorte(corte) {
    return [
        `📊 *Resumen Corte ${corte.frecuencia}*`,
        `📅 Fecha: ${corte.fecha}`,
        `✅ Ganado: ${formatearMoneda(corte.ganado)}`,
        `🔻 Gastado: ${formatearMoneda(corte.gastado)}`,
        `💳 Deudas: ${formatearMoneda(corte.deudas)}`,
        `💰 *Balance Final: ${formatearMoneda(corte.saldoFinal)}*`
    ].join('\n');
}

function construirMensajeMovimientos(tituloPeriodo, listaMovimientos) {
    const totales = calcularTotales(listaMovimientos);
    const top3Salidas = [...listaMovimientos]
        .filter(m => m.tipo !== 'ganancia')
        .sort((a, b) => b.monto - a.monto)
        .slice(0, 3)
        .map((m, idx) => `${idx + 1}. ${m.descripcion}: ${formatearMoneda(m.monto)}`)
        .join('\n') || 'Sin gastos registrados';

    return [
        `📊 *Resumen Mis Finanzas*`,
        `🗓️ *Periodo:* ${tituloPeriodo}`,
        ``,
        `✅ *Total Ganado:* ${formatearMoneda(totales.ganado)}`,
        `🔻 *Total Gastado:* ${formatearMoneda(totales.gastado)}`,
        `💳 *Deudas Pagadas:* ${formatearMoneda(totales.deudas)}`,
        `💰 *Balance Final:* ${formatearMoneda(totales.neto)}`,
        ``,
        `🏆 *Top 3 Salidas:*`,
        top3Salidas
    ].join('\n');
}

function exportarWhatsApp(origen) {
    if (origen === 'corte') {
        if (cortes.length === 0) return alert('No hay cortes registrados para enviar.');
        return abrirWhatsAppConMensaje(construirMensajeCorte(cortes[0]));
    }

    if (origen === 'mes') {
        const mes = obtenerElemento('mesReporte').value || FECHA_HOY_ISO.slice(0, 7);
        const movimientosMes = movimientos.filter(m => m.fecha.startsWith(mes));
        return abrirWhatsAppConMensaje(construirMensajeMovimientos(`Mes ${mes}`, movimientosMes));
    }

    const movimientosFiltrados = obtenerMovimientosFiltradosYOrdenados();
    const titulo = estadoUI.filtroActivo
        ? `${estadoUI.filtroActivo.inicio} a ${estadoUI.filtroActivo.fin}`
        : 'Historial General';

    abrirWhatsAppConMensaje(construirMensajeMovimientos(titulo, movimientosFiltrados));
}
// ==========================================
// 10B. RECORDATORIO DIARIO CON MENSAJES ROTATIVOS
// ==========================================
const MENSAJES_RECORDATORIO = [
    '💡 ¿Un café, un pasaje o una venta hoy? Anótalo en 5 segundos antes de que se olvide.',
    '🚀 Tu yo del futuro te agradecerá tener tus cuentas claras hoy. ¿Registramos el día?',
    '🧠 Los gastos hormiga son invisibles hasta que los escribes. ¿Qué moviste hoy?',
    '🎯 Cada registro te acerca a tu meta de ahorro. ¡Tómate 10 segundos y deja el día al día!',
    '✨ No necesitas ser perfecto, solo constante. ¿Anotamos los movimientos de hoy?',
    '💸 ¿Entró o salió dinero hoy? Un toque rápido ahora evita dolores de cabeza a fin de mes.',
    '📊 Tus gráficas se ven geniales cuando tienen datos reales. ¡Actualiza tu día!',
    '🔥 Mantén la racha viva: registra hoy aunque sea el gasto más pequeño.',
    '🛡️ Controlar tu plata empieza por saber a dónde va. ¿Qué anotamos hoy?',
    '⚡ Tip rápido: usa los Favoritos en Movimientos para registrar en 2 toques.',
    '🌱 Pequeños registros diarios construyen grandes resultados. ¿Cómo estuvo tu bolsillo hoy?',
    '👀 Hey, tu balance te extraña hoy. ¿Te faltó anotar algún gasto o ganancia?'
];

function obtenerMensajeRotativo() {
    const ultimoIndice = Number(localStorage.getItem('ultimoMsgNotifIdx') ?? -1);
    let nuevoIndice = Math.floor(Math.random() * MENSAJES_RECORDATORIO.length);
    if (nuevoIndice === ultimoIndice) {
        nuevoIndice = (nuevoIndice + 1) % MENSAJES_RECORDATORIO.length;
    }
    localStorage.setItem('ultimoMsgNotifIdx', nuevoIndice);
    return MENSAJES_RECORDATORIO[nuevoIndice];
}

function enviarNotificacionSistema(titulo, cuerpo) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready.then(reg => {
            reg.showNotification(titulo, { body: cuerpo, icon: 'icon-192.png' });
        }).catch(() => new Notification(titulo, { body: cuerpo }));
    } else {
        try {
            new Notification(titulo, { body: cuerpo });
        } catch (e) {
            console.warn('Notificación bloqueada por el navegador:', e);
        }
    }
}

function guardarConfigNotificacion() {
    const activa = obtenerElemento('cfgNotifActiva').value === 'si';
    const hora = obtenerElemento('cfgNotifHora').value || '20:00';

    configuracionApp.notifActiva = activa;
    configuracionApp.notifHora = hora;
    configuracionApp.ultimoAvisoFecha = '';
    guardarEnStorage(CLAVES_STORAGE.CONFIG, configuracionApp);

    if (!activa) {
        alert('Recordatorio diario desactivado.');
        return;
    }

    if ('Notification' in window) {
        Notification.requestPermission().then(permiso => {
            if (permiso === 'granted') {
                enviarNotificacionSistema('Mis Finanzas • ¡Listo!', `Te avisaré a las ${hora} si no has anotado hoy.`);
            } else {
                alert('Permiso de notificación bloqueado en el navegador. Te avisaré con banner dentro de la app.');
            }
        });
    }

    alert(`Recordatorio activado para las ${hora}.`);
    verificarRecordatorioDiario();
}

function mostrarBannerRecordatorio(mensaje) {
    if (obtenerElemento('bannerRecordatorio')) return;
    const banner = document.createElement('div');
    banner.id = 'bannerRecordatorio';
    banner.style.cssText = 'background:rgba(99,102,241,0.18); border:1px solid var(--acento); padding:12px; border-radius:14px; margin-bottom:14px; font-size:13px; display:flex; justify-content:space-between; align-items:center; gap:8px;';
    banner.innerHTML = `
        <span>${mensaje}</span>
        <button class="btn btn-primario" style="width:auto; margin:0; padding:6px 10px; font-size:11px;" onclick="this.parentElement.remove(); cambiarVista('gestion');">Anotar</button>
    `;
    const vistaControl = obtenerElemento('vista-control');
    if (vistaControl) vistaControl.prepend(banner);
}

function verificarRecordatorioDiario() {
    if (configuracionApp.notifActiva === false) return;

    const hoyLocal = new Date().toLocaleDateString('en-CA');
    if (configuracionApp.ultimoAvisoFecha === hoyLocal) return;

    const hayMovimientosHoy = movimientos.some(
        m => m.fecha === hoyLocal && !m.esBaseInicial && !m.idDeudaOrigen
    );
    if (hayMovimientosHoy) return;

    const ahora = new Date();
    const horaActual = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
    const horaObjetivo = configuracionApp.notifHora || '20:00';

    if (horaActual < horaObjetivo) return;

    const mensaje = obtenerMensajeRotativo();
    configuracionApp.ultimoAvisoFecha = hoyLocal;
    guardarEnStorage(CLAVES_STORAGE.CONFIG, configuracionApp);

    mostrarBannerRecordatorio(mensaje);
    enviarNotificacionSistema('Mis Finanzas • Recordatorio', mensaje);
}

function iniciarAplicacion() {
    obtenerElemento('fecha').valueAsDate = new Date();
    obtenerElemento('mesReporte').value = FECHA_HOY_ISO.slice(0, 7);

    if (obtenerElemento('cfgNotifActiva')) {
        obtenerElemento('cfgNotifActiva').value = configuracionApp.notifActiva === false ? 'no' : 'si';
        obtenerElemento('cfgNotifHora').value = configuracionApp.notifHora || '20:00';
    }

    inicializarTema();
    verificarAutomatizaciones();
    renderizarControl();
    verificarRecordatorioDiario();
    setInterval(verificarRecordatorioDiario, 60000);
}

function calcularIndicadoresSalud(totales) {
    const ingresos = totales.ganado;
    const totalDeudasActivas = deudasActivas.reduce((acc, d) => acc + d.montoTotal, 0);
    const pctEndeudamiento = ingresos > 0 ? Math.min(100, Math.round((totales.deudas / ingresos) * 100)) : 0;
    const pctAhorro = ingresos > 0 ? Math.max(0, Math.round((totales.neto / ingresos) * 100)) : 0;

    const recomendaciones = [];
    if (totales.neto < 0) recomendaciones.push('Tus salidas superaron tus ingresos este periodo; prioriza reducir gastos variables.');
    if (pctEndeudamiento > 30) recomendaciones.push('Tu pago de deudas supera el 30% de tus ingresos; evita adquirir nuevas cuotas.');
    if (pctAhorro >= 20) recomendaciones.push('Excelente capacidad de ahorro (20% o más); destina este excedente a tu fondo de reserva.');
    if (recomendaciones.length === 0) recomendaciones.push('Mantienes un flujo equilibrado; continúa registrando tus movimientos diarios.');

    return { totalDeudasActivas, pctEndeudamiento, pctAhorro, recomendaciones };
}

function construirHtmlTablaDeudas() {
    if (deudasActivas.length === 0) return '<p style="font-size:12px; color:#64748b;">Sin deudas activas registradas.</p>';

    const filas = deudasActivas.map(d => `
        <tr>
            <td>${d.nombre}</td>
            <td>${formatearMoneda(d.montoTotal)}</td>
            <td>${d.cuotas} cuotas</td>
            <td>${d.fechaPago}</td>
        </tr>`).join('');

    return `<table class="rad-tabla">
        <thead><tr><th>Deuda</th><th>Monto Total</th><th>Plazo</th><th>Próximo Pago</th></tr></thead>
        <tbody>${filas}</tbody>
    </table>`;
}

function generarRadiografiaPDF() {
    const mes = obtenerElemento('mesReporte')?.value || FECHA_HOY_ISO.slice(0, 7);
    const movsPeriodo = movimientos.filter(m => m.fecha.startsWith(mes));
    const totales = calcularTotales(movsPeriodo);
    const salud = calcularIndicadoresSalud(totales);

    const contenedor = obtenerElemento('contenedorRadiografiaPrint');
    contenedor.innerHTML = `
        <div class="rad-header">
            <div><h2 style="margin:0;">Radiografía Financiera</h2><small>Periodo analizado: ${mes}</small></div>
            <div style="text-align:right;"><small>Emitido: ${FECHA_HOY_ISO}</small><br><strong>Mis Finanzas</strong></div>
        </div>
        <div class="rad-grid">
            <div class="rad-card"><small>Ingresos</small><strong style="color:#10b981;">${formatearMoneda(totales.ganado)}</strong></div>
            <div class="rad-card"><small>Gastos</small><strong style="color:#ef4444;">${formatearMoneda(totales.gastado)}</strong></div>
            <div class="rad-card"><small>Deudas Pagadas</small><strong style="color:#f59e0b;">${formatearMoneda(totales.deudas)}</strong></div>
            <div class="rad-card"><small>Balance Neto</small><strong>${formatearMoneda(totales.neto)}</strong></div>
        </div>
        <div class="rad-sec">
            <h3>Indicadores de Salud Económica</h3>
            <small>Capacidad de Ahorro: <strong>${salud.pctAhorro}%</strong></small>
            <div class="rad-barra-bg"><div class="rad-barra-fill" style="width:${salud.pctAhorro}%; background:#10b981;"></div></div>
            <small>Carga de Endeudamiento del Mes: <strong>${salud.pctEndeudamiento}%</strong> (Deuda total activa: ${formatearMoneda(salud.totalDeudasActivas)})</small>
            <div class="rad-barra-bg"><div class="rad-barra-fill" style="width:${salud.pctEndeudamiento}%; background:#f59e0b;"></div></div>
        </div>
        <div class="rad-sec">
            <h3>Resumen de Deudas Activas</h3>
            ${construirHtmlTablaDeudas()}
        </div>
        <div class="rad-sec">
            <h3>Diagnóstico y Recomendaciones</h3>
            <ul style="margin:0; padding-left:18px; font-size:12px;">
                ${salud.recomendaciones.map(r => `<li style="border:none; padding:2px 0;">${r}</li>`).join('')}
            </ul>
        </div>
    `;

    window.print();
}
iniciarAplicacion(); 
