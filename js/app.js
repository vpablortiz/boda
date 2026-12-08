// Web de boda · Sara y Pablo — comportamiento de la página
(() => {
  'use strict';

  const BODA = new Date('2027-05-01T12:30:00+02:00').getTime();
  const IBAN = 'ES7715830001139143486074';
  const COLORES_PETALO = ['#F4B6CF', '#E98AB1', '#F1E0A0', '#F7C9DA', '#D9729E', '#F4B6CF', '#F1E0A0', '#E98AB1'];
  const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Script de Google conectado a la hoja de invitados (js/config.js). En local se usa el simulador de scripts/servir.mjs.
  const API = window.BODA_API || (location.hostname === 'localhost' ? '/api-prueba' : '');

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const dos = (n) => String(n).padStart(2, '0');
  const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Invitación: el slug va en la ruta (/ana-y-luis) o en ?i= ----------

  function leerSlug() {
    const porParametro = new URLSearchParams(location.search).get('i');
    if (porParametro) return porParametro.trim().toLowerCase();
    const ultimo = location.pathname.split('/').filter(Boolean).pop() || '';
    if (/\.[a-z0-9]+$/i.test(ultimo)) return '';
    return decodeURIComponent(ultimo).toLowerCase();
  }

  const slug = leerSlug();

  // Invitaciones de prueba (js/invitados.js): se ven igual pero no se guardan.
  function invitacionDePrueba() {
    const demo = (window.INVITADOS || {})[slug];
    if (!demo) return null;
    return {
      hola: demo.hola,
      saludo: demo.saludo,
      personas: demo.personas.map((nombre) => ({ fila: null, nombre, asiste: '', bus: '', alergias: '' })),
      guardar: false
    };
  }

  async function cargarInvitacion() {
    const demo = invitacionDePrueba();
    if (demo || !slug || !API) return demo;
    const respuesta = await fetch(`${API}?i=${encodeURIComponent(slug)}`);
    const datos = await respuesta.json();
    if (!datos.ok) return null;
    return { hola: `Hola, ${datos.saludo}`, saludo: datos.saludo, personas: datos.personas, guardar: true };
  }

  async function guardarRespuesta(datos) {
    // Texto plano para que el navegador no pida permiso previo (CORS) al script de Google.
    const respuesta = await fetch(API, { method: 'POST', body: JSON.stringify(datos) });
    const resultado = await respuesta.json();
    if (!resultado.ok) throw new Error(resultado.error || 'no-guardado');
  }

  // ---------- Cuenta atrás ----------

  const cuenta = { dias: $('#cd-dias'), horas: $('#cd-horas'), min: $('#cd-min'), seg: $('#cd-seg') };

  function actualizarCuenta() {
    const falta = Math.max(0, BODA - Date.now());
    cuenta.dias.textContent = Math.floor(falta / 864e5);
    cuenta.horas.textContent = dos(Math.floor(falta / 36e5) % 24);
    cuenta.min.textContent = dos(Math.floor(falta / 6e4) % 60);
    cuenta.seg.textContent = dos(Math.floor(falta / 1e3) % 60);
  }

  actualizarCuenta();
  setInterval(actualizarCuenta, 1000);

  // ---------- Aparición de bloques al hacer scroll ----------

  const revelables = $$('.revelar');
  if ('IntersectionObserver' in window && !sinMovimiento) {
    const observador = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('visible');
        observador.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    revelables.forEach((el) => observador.observe(el));
  } else {
    revelables.forEach((el) => el.classList.add('visible'));
  }

  // ---------- Nuestra historia: un capítulo por tramo de scroll ----------

  const pista = $('#pista');
  const escena = $('#escena');
  const capitulos = $$('.capitulo');
  const puntos = $$('#puntos span');
  const folio = $('#folio');
  const sigue = $('#sigue');
  let activo = -1;
  let pendiente = 0;

  function mostrarCapitulo(i) {
    if (i === activo) return;
    activo = i;
    capitulos.forEach((c, k) => {
      c.classList.toggle('activo', k === i);
      c.classList.toggle('pasado', k < i);
      c.setAttribute('aria-hidden', k === i ? 'false' : 'true');
    });
    puntos.forEach((p, k) => p.classList.toggle('activo', k === i));
    folio.textContent = dos(i + 1) + ' / ' + dos(capitulos.length);
    sigue.classList.toggle('oculto', i === capitulos.length - 1);
  }

  function medirHistoria() {
    pendiente = 0;
    const caja = pista.getBoundingClientRect();
    const recorrido = Math.max(1, caja.height - escena.offsetHeight);
    const progreso = Math.min(1, Math.max(0, -caja.top / recorrido));
    mostrarCapitulo(Math.min(capitulos.length - 1, Math.floor(progreso * capitulos.length)));
  }

  const alMover = () => { if (!pendiente) pendiente = requestAnimationFrame(medirHistoria); };
  window.addEventListener('scroll', alMover, { passive: true });
  window.addEventListener('resize', alMover);
  medirHistoria();

  // ---------- Confirmación de asistencia ----------

  const formulario = $('#formulario');
  const exito = $('#exito');
  const cargando = $('#cargando');

  async function iniciarConfirmacion() {
    cargando.hidden = !slug;
    let invitacion = null;
    try {
      invitacion = await cargarInvitacion();
    } catch (err) {
      invitacion = null;
    }
    cargando.hidden = true;

    if (!invitacion) {
      $('#aviso-enlace').hidden = false;
      return;
    }

    const solo = invitacion.personas.length === 1;
    $('#saludo').textContent = invitacion.hola;
    $('#titulo-confirmar').textContent = solo ? '¿Nos confirmas?' : '¿Nos confirmáis?';
    prepararFormulario(invitacion, solo);
  }

  function prepararFormulario(invitacion, solo) {
    formulario.hidden = false;
    $('#formulario-nombre').textContent = invitacion.saludo;

    const respuestas = invitacion.personas.map((p) => ({ asiste: p.asiste || '', bus: p.bus || '' }));
    const lista = $('#personas');
    const botonEnviar = $('#enviar');
    const falta = $('#falta');
    const errorEnvio = $('#error-envio');

    const yaRespondido = $('#ya-respondido');
    yaRespondido.hidden = !respuestas.some((r) => r.asiste);
    if (solo) yaRespondido.textContent = 'Ya tenemos tu respuesta. Si cambia algo, puedes modificarla aquí.';

    lista.innerHTML = invitacion.personas.map((persona, i) => {
      const n = escapar(persona.nombre);
      return `
<fieldset class="persona" data-i="${i}">
<legend>${n}</legend>
<div class="persona-campos">
<div class="campo">
<p class="etiqueta">${solo ? '¿Vienes?' : '¿Viene?'}</p>
<div class="opciones">
<button type="button" class="opcion" data-campo="asiste" data-valor="si" aria-pressed="false">Sí, allí estaré</button>
<button type="button" class="opcion" data-campo="asiste" data-valor="no" aria-pressed="false">No podré</button>
</div>
</div>
<div class="persona-extra" hidden>
<div class="campo">
<label class="etiqueta" for="alergias-${i}">Alergias o intolerancias</label>
<input class="entrada" id="alergias-${i}" type="text" maxlength="300" placeholder="Ninguna / gluten, marisco…" autocomplete="off" value="${escapar(persona.alergias || '')}">
</div>
<div class="campo">
<p class="etiqueta">${solo ? '¿Usarás el autobús?' : '¿Usará el autobús?'}</p>
<div class="opciones">
<button type="button" class="opcion" data-campo="bus" data-valor="si" aria-pressed="false">Sí</button>
<button type="button" class="opcion" data-campo="bus" data-valor="no" aria-pressed="false">No</button>
</div>
</div>
</div>
</div>
</fieldset>`;
    }).join('');

    function actualizarFormulario() {
      $$('.persona', lista).forEach((fs) => {
        const r = respuestas[fs.dataset.i];
        $$('.opcion', fs).forEach((b) => b.setAttribute('aria-pressed', String(r[b.dataset.campo] === b.dataset.valor)));
        $('.persona-extra', fs).hidden = r.asiste !== 'si';
      });
      const pendientes = invitacion.personas.filter((p, i) => !respuestas[i].asiste || (respuestas[i].asiste === 'si' && !respuestas[i].bus));
      botonEnviar.disabled = pendientes.length > 0;
      falta.hidden = pendientes.length === 0;
      falta.textContent = 'Falta por completar: ' + pendientes.map((p) => p.nombre).join(', ') + '.';
    }

    lista.addEventListener('click', (e) => {
      const boton = e.target.closest('.opcion');
      if (!boton) return;
      respuestas[boton.closest('.persona').dataset.i][boton.dataset.campo] = boton.dataset.valor;
      errorEnvio.hidden = true;
      actualizarFormulario();
    });

    botonEnviar.addEventListener('click', async () => {
      const datos = {
        slug,
        personas: invitacion.personas.map((p, i) => {
          const r = respuestas[i];
          const viene = r.asiste === 'si';
          return { fila: p.fila, asiste: r.asiste, bus: viene ? r.bus : '', alergias: viene ? $('#alergias-' + i).value.trim() : '' };
        })
      };

      if (invitacion.guardar) {
        botonEnviar.disabled = true;
        botonEnviar.textContent = 'Enviando…';
        errorEnvio.hidden = true;
        try {
          await guardarRespuesta(datos);
        } catch (err) {
          errorEnvio.hidden = false;
          botonEnviar.textContent = 'Confirmar asistencia';
          actualizarFormulario();
          return;
        }
        botonEnviar.textContent = 'Confirmar asistencia';
      }

      const nadieViene = datos.personas.every((p) => p.asiste === 'no');
      $('#exito-texto').textContent = nadieViene
        ? 'Os echaremos de menos. ¡Gracias por avisarnos!'
        : (solo ? 'Ya queda un día menos para verte.' : 'Ya queda un día menos para veros.');
      lanzarPetalos();
      formulario.hidden = true;
      exito.hidden = false;
      exito.scrollIntoView({ behavior: sinMovimiento ? 'auto' : 'smooth', block: 'center' });
    });

    $('#modificar').addEventListener('click', () => {
      exito.hidden = true;
      formulario.hidden = false;
      actualizarFormulario();
    });

    actualizarFormulario();
  }

  function lanzarPetalos() {
    const icono = $('#exito-icono');
    $$('.estallido', icono).forEach((el) => el.remove());
    if (sinMovimiento) return;
    COLORES_PETALO.forEach((color, i) => {
      const giro = document.createElement('span');
      giro.className = 'estallido';
      giro.setAttribute('aria-hidden', 'true');
      giro.style.transform = `rotate(${i * 45}deg)`;
      const petalo = document.createElement('i');
      petalo.style.background = color;
      giro.appendChild(petalo);
      icono.insertBefore(giro, icono.firstChild);
    });
  }

  iniciarConfirmacion();

  // ---------- Lista de bodas: el sobre ----------

  const sobre = $('#sobre');
  const abrirSobre = $('#abrir-sobre');
  const iban = $('#iban');
  const avisoCopia = $('#aviso-copia');

  abrirSobre.addEventListener('click', () => {
    sobre.classList.add('abierto');
    abrirSobre.hidden = true;
    $('#toca-sobre').hidden = true;
  });

  // El IBAN se copia al tocarlo.
  iban.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(IBAN);
      avisoCopia.textContent = '¡Copiado!';
      avisoCopia.classList.add('copiado');
    } catch (err) {
      // Sin permiso de portapapeles: el IBAN sigue visible para copiarlo a mano.
      avisoCopia.textContent = 'Mantén pulsado el número para copiarlo';
    }
  });
})();
