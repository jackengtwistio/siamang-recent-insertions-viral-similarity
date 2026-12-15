// Cargar los datos generados por preparar.py.
const data = window.SIAMANG_DATA;
const $ = id => document.getElementById(id);

if (!data)
    throw new Error('Ejecuta preparar.py para generar datos.js primero.');


// Dividir una secuencia en líneas de 80 caracteres.
function formatearSecuencia(s) {
    return (s.match(/.{1,80}/g) || []).join('\n');
}


// Obtener el complemento inverso del ADN.
// Incluye los códigos de bases ambiguas de IUPAC.
function complementoInverso(s) {
    const pares = {
        A: 'T', T: 'A', C: 'G', G: 'C',
        R: 'Y', Y: 'R', S: 'S', W: 'W',
        K: 'M', M: 'K', B: 'V', V: 'B',
        D: 'H', H: 'D', N: 'N'
    };

    return [...s].reverse().map(b => pares[b] || b).join('');
}


// Crear una opción para un menú desplegable.
function crearOpcion(valor, etiqueta) {
    const e = document.createElement('option');
    e.value = valor;
    e.textContent = etiqueta;
    return e;
}


// Crear un enlace a una secuencia de NCBI.
function crearEnlace(texto, tipo, id) {
    const a = document.createElement('a');
    a.textContent = texto;
    a.href = 'https://www.ncbi.nlm.nih.gov/' +
        tipo + '/' + encodeURIComponent(id);
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
}


// Obtener el grupo correspondiente a la proteína seleccionada.
function grupoActual() {
    return data.groups[Number($('protein').value)];
}


// Mostrar la información de la proteína y sus fragmentos asociados.
function mostrarGrupo() {
    const g = grupoActual();
    if (!g) return;

    $('title').textContent = g.title;

    $('links').replaceChildren(
        crearEnlace('Proteína en NCBI', 'protein', g.protein)
    );

    // Añadir el enlace de nucleótidos si existe una accesión.
    if (g.nucleotide) {
        $('links').append(
            ' · ',
            crearEnlace('Nucleótidos en NCBI', 'nuccore', g.nucleotide)
        );
    }

    $('groupCount').textContent =
        `${g.total} inserciones candidatas asignadas · ${g.hits.length} mostradas`;

    // Crear la lista de fragmentos asociados a la proteína.
    $('fragment').replaceChildren(
        ...g.hits.map((h, i) =>
            crearOpcion(i,
                `${h.id} — ${h.identity}% de identidad de aa · ${h.length} aa · E=${h.evalue}`
            )
        )
    );

    mostrarCoincidencia();
}


// Mostrar las estadísticas y secuencias del fragmento seleccionado.
function mostrarCoincidencia() {
    const g = grupoActual();
    const h = g?.hits[Number($('fragment').value)];

    $('detail').hidden = !h;
    if (!h) return;

    // Desactivar los botones al llegar al primer o último fragmento.
    $('prev').disabled =
        Number($('fragment').value) === 0;

    $('next').disabled =
        Number($('fragment').value) >= g.hits.length - 1;

    // Determinar la orientación y las coordenadas del alineamiento.
    const hebra = h.qstart <= h.qend ? '+' : '-';
    const inicio = Math.min(h.qstart, h.qend);
    const fin = Math.max(h.qstart, h.qend);
    const secuencia = h.sequence || '';

    // Estadísticas originales de DIAMOND.
    const estadisticas = [
        ['ID de la inserción candidata', h.id],
        ['Proteína de referencia', h.protein],
        ['Identidad de aminoácidos', h.identity + '%'],
        ['Longitud del alineamiento proteico', h.length + ' aa'],
        ['Aminoácidos no idénticos', h.mismatch],
        ['Aperturas de huecos', h.gapopen],
        ['Coordenadas del ADN de consulta (base 1, inclusivas)',
            `${h.qstart}–${h.qend} (${hebra})`],
        ['Coordenadas de la proteína de referencia (base 1, inclusivas)',
            `${h.sstart}–${h.send} aa`],
        ['Valor E', h.evalue],
        ['Bit score', h.bitscore]
    ];

    // Construir la tabla HTML de estadísticas.
    $('stats').replaceChildren(
        ...estadisticas.map(([nombre, valor]) => {
            const tr = document.createElement('tr');
            const th = document.createElement('th');
            const td = document.createElement('td');

            th.textContent = nombre;
            td.textContent = valor;
            tr.append(th, td);

            return tr;
        })
    );

    // Comprobar que las coordenadas están dentro del fragmento.
    const valido =
        secuencia.length > 0 &&
        inicio >= 1 &&
        fin <= secuencia.length;

    $('queryLabel').textContent = secuencia
        ? `Longitud de la inserción candidata: ${secuencia.length} pb · región alineada: ${inicio}–${fin} pb`
        : 'No se encontró la secuencia en el FASTA de entrada.';

    $('track').hidden = !valido;

    // Representar gráficamente la posición de la región alineada.
    if (valido) {
        $('queryBar').style.left =
            100 * (inicio - 1) / secuencia.length + '%';

        $('queryBar').style.width =
            100 * (fin - inicio + 1) / secuencia.length + '%';
    }

    $('queryNote').textContent = valido
        ? (hebra === '-'
            ? 'Región alineada en complemento inverso (orientación codificante).'
            : 'Región alineada en orientación directa.')
        : 'No se dispone de una región válida de la secuencia.';

    // Extraer el ADN alineado en la orientación correspondiente.
    // DIAMOND utiliza coordenadas de base 1; slice utiliza base 0.
    $('querySeq').textContent = valido
        ? formatearSecuencia(hebra === '-'
            ? complementoInverso(secuencia.slice(inicio - 1, fin))
            : secuencia.slice(inicio - 1, fin))
        : 'No disponible';

    $('fullSeq').textContent =
        secuencia ? formatearSecuencia(secuencia) : 'No disponible';

    // Recuperar los codones correspondientes a la proteína alineada.
    // Cada aminoácido corresponde a tres nucleótidos.
    const referencia = g.reference || '';
    const a = 3 * (Math.min(h.sstart, h.send) - 1);
    const b = 3 * Math.max(h.sstart, h.send);

    const cdsValida =
        referencia && a >= 0 && b <= referencia.length;

    $('refLabel').textContent = cdsValida
        ? `CDS de referencia: ${referencia.length} nt · región correspondiente al alineamiento proteico: ${a + 1}–${b} nt (proyección de coordenadas, no un alineamiento de nucleótidos).`
        : (referencia
            ? 'La CDS está disponible, pero las coordenadas proteicas no pueden proyectarse sobre ella.'
            : 'No hay una CDS almacenada. Consulta los enlaces a NCBI.');

    $('refSeq').textContent = cdsValida
        ? formatearSecuencia(referencia.slice(a, b))
        : (referencia
            ? formatearSecuencia(referencia)
            : 'No disponible');
}


// Clasificar las diferencias entre nucleótidos.
function claseSustitucion(ref, alt) {
    if (ref === '-' || alt === '-') return 'gap';
    if (ref === alt) return '';

    // Excluir bases ambiguas de la clasificación.
    if (!/^[ACGT]$/.test(ref) ||
        !/^[ACGT]$/.test(alt))
        return 'ambiguous';

    // Transiciones: A↔G y C↔T.
    // Transversiones: los demás cambios entre bases.
    return ['AG', 'GA', 'CT', 'TC'].includes(ref + alt)
        ? 'transition'
        : 'transversion';
}


// Reconstruir el alineamiento proteico original mediante BTOP.
// No se realiza un nuevo alineamiento.
function reconstruirAlineamiento(h, g) {
    const q = h.qaa.replace(/-/g, '').toUpperCase();
    const r = h.saa.replace(/-/g, '').toUpperCase();

    // BTOP representa coincidencias, sustituciones y huecos.
    const tokens = h.btop.match(/\d+|[A-Z*?-]{2}/g) || [];

    if (tokens.join('') !== h.btop)
        throw Error('Formato BTOP no compatible');

    let i = 0, j = 0;
    let qa = '', ra = '';

    // Reconstruir las dos secuencias alineadas.
    for (const t of tokens) {

        // Un número indica aminoácidos idénticos consecutivos.
        if (/^\d+$/.test(t)) {
            const n = Number(t);

            qa += q.slice(i, i + n);
            ra += r.slice(j, j + n);

            i += n;
            j += n;

        } else {

            // Dos caracteres indican una sustitución o un hueco.
            if (t === '--') throw Error('BTOP no válido');

            qa += t[0] === '-' ? '-' : q[i++];
            ra += t[1] === '-' ? '-' : r[j++];
        }
    }

    // Verificar la longitud y los huecos del alineamiento reconstruido.
    const contarHuecos = s => s.replace(/[^-]/g, '').length;

    if (i !== q.length ||
        j !== r.length ||
        qa.length !== h.length ||
        ra.length !== h.length ||
        contarHuecos(qa) + contarHuecos(ra) !== h.gaps ||
        j !== h.send - h.sstart + 1)
        throw Error('Alineamiento inconsistente');

    const inicio = Math.min(h.qstart, h.qend);
    const fin = Math.max(h.qstart, h.qend);

    const secuencia = h.sequence || '';
    const region = secuencia.slice(inicio - 1, fin).toUpperCase();

    // Recuperar el ADN del siamang en orientación codificante.
    const qnt = inicio >= 1 && fin <= secuencia.length
        ? (h.qstart > h.qend
            ? complementoInverso(region)
            : region)
        : '';

    const ref = g.reference || '';

    // Recuperar la región de la CDS correspondiente a la proteína.
    const rnt = h.sstart >= 1 &&
        3 * h.send <= ref.length
        ? ref.slice(
            3 * (h.sstart - 1),
            3 * h.send
        ).toUpperCase()
        : '';

    // Proyectar los codones sobre el alineamiento proteico.
    function proyectarCodones(aa, nt) {

        // Comprobar que existen tres nucleótidos por aminoácido.
        if (!nt ||
            nt.length !== 3 * aa.replace(/-/g, '').length)
            return null;

        let p = 0;
        let resultado = '';

        // Código genético estándar en orden TCAG.
        const bases = 'TCAG';
        const codigo =
            'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';

        for (const a of aa) {

            // Un hueco proteico se representa con tres huecos de ADN.
            if (a === '-') {
                resultado += '---';
                continue;
            }

            const codon = nt.slice(p, p + 3);
            p += 3;

            // Verificar que el codón corresponde al aminoácido.
            if (/^[ACGT]{3}$/.test(codon) && a !== 'X') {
                const indice =
                    16 * bases.indexOf(codon[0]) +
                    4 * bases.indexOf(codon[1]) +
                    bases.indexOf(codon[2]);

                if (codigo[indice] !== a)
                    return null;
            }

            resultado += codon;
        }

        return resultado;
    }

    // Devolver las secuencias proteicas y las proyecciones de ADN.
    return {
        qa,
        ra,
        qd: proyectarCodones(qa, qnt),
        rd: proyectarCodones(ra, rnt)
    };
}


// Colorear las diferencias entre nucleótidos.
function colorearSecuencia(panel, secuencia, otra = null) {
    panel.replaceChildren();

    const etiquetas = {
        transition: 'transición',
        transversion: 'transversión',
        ambiguous: 'base ambigua',
        gap: 'hueco'
    };

    for (let i = 0; i < secuencia.length; i++) {
        const span = document.createElement('span');
        span.textContent = secuencia[i];

        if (secuencia[i] === '-') {
            span.className = 'gap';

        } else if (otra && otra[i] !== '-') {
            span.className =
                claseSustitucion(otra[i], secuencia[i]);

            // Mostrar el tipo de sustitución al pasar el cursor.
            span.title =
                `${otra[i]} → ${secuencia[i]} ${etiquetas[span.className] || ''}`;
        }

        panel.append(span);

        // Insertar un salto de línea cada 78 caracteres.
        if ((i + 1) % 78 === 0)
            panel.append(document.createTextNode('\n'));
    }
}


// Resaltar la región alineada dentro de la secuencia completa.
function resaltarRegionAlineada(h) {
    const secuencia = h.sequence || '';
    const inicio = Math.min(h.qstart, h.qend);
    const fin = Math.max(h.qstart, h.qend);

    const panel = $('fullSeq');
    panel.replaceChildren();

    for (let i = 0; i < secuencia.length; i++) {
        const posicion = i + 1;
        const span = document.createElement('span');

        span.textContent = secuencia[i];
        span.title = `Posición en el fragmento del siamang: ${posicion}`;

        // Resaltar todas las bases de la región alineada.
        if (posicion >= inicio && posicion <= fin)
            span.classList.add('hit-region');

        // Marcar el inicio del alineamiento.
        if (posicion === h.qstart) {
            span.classList.add('hit-start');
            span.title += ' — inicio del alineamiento';
        }

        if (posicion === h.qend)
            span.title += ' — fin del alineamiento';

        panel.append(span);

        if ((i + 1) % 78 === 0)
            panel.append(document.createTextNode('\n'));
    }
}


// Mostrar el alineamiento proteico en bloques de 60 aminoácidos.
function mostrarAlineamientoProteico(panel, qa, ra) {
    panel.replaceChildren();

    const ancho = 60;

    for (let i = 0; i < qa.length; i += ancho) {
        const consulta = qa.slice(i, i + ancho);
        const referencia = ra.slice(i, i + ancho);

        // Primera fila: proteína de referencia.
        panel.append(document.createTextNode('Referencia '));

        for (let j = 0; j < referencia.length; j++) {
            const r = referencia[j];
            const q = consulta[j];
            const span = document.createElement('span');

            span.textContent = r;

            // Aplicar colores según el tipo de coincidencia.
            if (r === '-' || q === '-') {
                span.className = 'aa-gap';
                span.title = `Referencia: ${r} | Siamang: ${q} (hueco)`;

            } else if (r !== q) {
                span.className = 'aa-diff';
                span.title = `Referencia: ${r} | Siamang: ${q} (sustitución)`;

            } else {
                span.className = 'aa-match';
                span.title = `Referencia: ${r} | Siamang: ${q} (identidad)`;
            }

            panel.append(span);
        }

        panel.append(document.createTextNode('\n'));

        // Línea central:
        // | = identidad, . = sustitución, espacio = hueco.
        panel.append(document.createTextNode('           '));

        for (let j = 0; j < consulta.length; j++) {
            const r = referencia[j];
            const q = consulta[j];

            let marca = ' ';

            if (r === q && r !== '-') marca = '|';
            else if (r === '-' || q === '-') marca = ' ';
            else marca = '.';

            panel.append(document.createTextNode(marca));
        }

        panel.append(document.createTextNode('\n'));

        // Tercera fila: secuencia traducida del siamang.
        panel.append(document.createTextNode('Siamang    '));

        for (let j = 0; j < consulta.length; j++) {
            const q = consulta[j];
            const r = referencia[j];
            const span = document.createElement('span');

            span.textContent = q;

            if (r === '-' || q === '-') {
                span.className = 'aa-gap';
                span.title = `Referencia: ${r} | Siamang: ${q} (hueco)`;

            } else if (r !== q) {
                span.className = 'aa-diff';
                span.title = `Referencia: ${r} | Siamang: ${q} (sustitución)`;

            } else {
                span.className = 'aa-match';
                span.title = `Referencia: ${r} | Siamang: ${q} (identidad)`;
            }

            panel.append(span);
        }

        panel.append(document.createTextNode('\n\n'));
    }
}


// Mostrar el alineamiento reconstruido y las diferencias de ADN.
function mostrarAlineamiento() {
    const g = grupoActual();
    const h = g?.hits[Number($('fragment').value)];

    if (!h) return;

    resaltarRegionAlineada(h);

    $('proteinAlignment').textContent = '';

    let alineamiento;

    // Intentar reconstruir el alineamiento mediante BTOP.
    try {
        alineamiento = reconstruirAlineamiento(h, g);

    } catch (e) {
        $('queryNote').textContent =
            'No se pudo reconstruir el alineamiento: ' + e.message;
        return;
    }

    mostrarAlineamientoProteico(
        $('proteinAlignment'),
        alineamiento.qa,
        alineamiento.ra
    );

    let transiciones = 0;
    let transversiones = 0;

    // Mostrar las proyecciones de ADN cuando estén disponibles.
    if (alineamiento.qd)
        colorearSecuencia(
            $('querySeq'),
            alineamiento.qd,
            alineamiento.rd
        );

    if (alineamiento.rd)
        colorearSecuencia(
            $('refSeq'),
            alineamiento.rd
        );

    // Contar las diferencias entre los codones proyectados.
    // No son resultados de un alineamiento BLASTN independiente.
    if (alineamiento.qd && alineamiento.rd) {

        for (let i = 0; i < alineamiento.qd.length; i++) {
            const clase = claseSustitucion(
                alineamiento.rd[i],
                alineamiento.qd[i]
            );

            if (clase === 'transition') transiciones++;
            if (clase === 'transversion') transversiones++;
        }

        $('queryNote').textContent =
            `Transiciones: ${transiciones} · ` +
            `Transversiones: ${transversiones} · ` +
            `Aperturas de huecos: ${h.gapopen} · ` +
            `Posiciones con huecos proteicos: ${h.gaps}`;

        $('refLabel').textContent =
            'CDS de referencia proyectada sobre el alineamiento proteico de DIAMOND.';

    } else {

        $('queryNote').textContent =
            `Posiciones con huecos proteicos: ${h.gaps}. ` +
            'Comparación de nucleótidos no disponible: CDS o secuencia de consulta ausente o incompatible.';
    }
}


// Ampliar la función de visualización para incluir los alineamientos.
const mostrarCoincidenciaOriginal = mostrarCoincidencia;

mostrarCoincidencia = function () {
    mostrarCoincidenciaOriginal();
    mostrarAlineamiento();
};


// ============================================================
// INICIALIZACIÓN DEL VISOR
// ============================================================

// Mostrar el número total de fragmentos y proteínas.
$('summary').textContent =
    `${data.total} inserciones candidatas distintas con coincidencias proteicas · ${data.groups.length} proteínas de referencia`;


// Crear el menú desplegable de proteínas de referencia.
$('protein').replaceChildren(
    ...data.groups.map((g, i) =>
        crearOpcion(i, `${g.title} — ${g.total} inserciones candidatas`)
    )
);


// Actualizar la información cuando cambia la selección.
$('protein').onchange = mostrarGrupo;
$('fragment').onchange = mostrarCoincidencia;


// Botón para mostrar el fragmento anterior.
$('prev').onclick = () => {
    $('fragment').selectedIndex--;
    mostrarCoincidencia();
};


// Botón para mostrar el fragmento siguiente.
$('next').onclick = () => {
    $('fragment').selectedIndex++;
    mostrarCoincidencia();
};


// Mostrar el primer grupo o desactivar los controles si no hay datos.
if (data.groups.length) {
    mostrarGrupo();

} else {
    $('protein').disabled = true;
    $('fragment').disabled = true;
    $('prev').disabled = true;
    $('next').disabled = true;
}