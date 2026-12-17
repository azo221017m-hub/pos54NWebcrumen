// Utilidades para generar el recibo de pago con soporte para múltiples anchos de papel
import { extractShortFolio } from './formatters';
import { setSkipBeforeUnload } from '../services/sessionService';
import { getPaperConfig, getMediaPrintCss } from './ticketLayout';

// Retardo para restaurar la protección de beforeunload tras abrir WhatsApp.
// El protocolo whatsapp:// abre la app nativa sin descargar la página;
// este retardo da margen al navegador para completar la navegación de protocolo.
const WHATSAPP_NAVIGATION_DELAY_MS = 1500;

// Referencia al timeout pendiente para evitar conflictos si se llama varias veces
let whatsappTimeoutId: ReturnType<typeof setTimeout> | null = null;

export interface ItemRecibo {
  nombreproducto: string;
  cantidad: number;
  preciounitario: number;
  subtotal: number;
  moderadores?: string | null;
}

export interface DetallePagoRecibo {
  formadepago: string;
  importe: number;
  referencia?: string | null;
}

export interface DatosRecibo {
  // Header
  logotipo?: string | null;
  nombredenegocio: string;
  rfc?: string;
  direccionfiscal?: string;
  encabezado?: string;
  // Ticket info
  tipodeventa?: string;   // MESA | LLEVAR | DOMICILIO | ...
  nombremesa?: string;    // Solo para MESA: nombre o número de la mesa
  folioventa?: string;
  fechadeventa?: string;
  // Detalle
  items: ItemRecibo[];
  // Totales
  subtotal?: number;
  descuentos?: number;
  impuestos?: number;
  total: number;
  // Pago
  formadepago: string;
  importedepago: number;
  importerecibido?: number;
  referencia?: string | null;
  cambio?: number;
  // Detalle de pagos mixtos
  detallesPagosMixtos?: DetallePagoRecibo[];
  // Footer
  telefonopedidos?: string;
  pie?: string;
}

/**
 * Genera el HTML del recibo de pago adaptado al ancho de papel configurado.
 * @param datos  Datos del recibo
 * @param anchoPapel  Ancho de papel ('48mm' | '58mm' | '76mm' | '80mm' | 'A4'). Si no se indica
 *                    se usa el configurado en localStorage (por defecto 58mm).
 */
export function generarHtmlRecibo(datos: DatosRecibo, anchoPapel?: string): string {
  const {
    nombredenegocio,
    rfc,
    direccionfiscal,
    encabezado,
    tipodeventa,
    nombremesa,
    folioventa,
    fechadeventa,
    items,
    subtotal,
    descuentos,
    impuestos,
    total,
    formadepago,
    importedepago,
    importerecibido,
    referencia,
    cambio,
    detallesPagosMixtos,
    telefonopedidos,
    pie,
  } = datos;

  const cfg = getPaperConfig(anchoPapel);
  const w = cfg.cssWidth;
  const fs = cfg.fontSize;
  const fsMd = cfg.fontSizeMd;
  const fsSm = cfg.fontSizeSm;
  const fsLg = cfg.fontSizeLg;

  const fmt = (n: number) => `$${Number(n).toFixed(2)}`;

  const itemsHtml = items
    .map((item) => {
      const modHtml = item.moderadores
        ? `<div class="mod">${escapeHtml(item.moderadores)}</div>`
        : '';
      return `
        <div class="item">
          <div class="item-nombre">${escapeHtml(item.nombreproducto)}</div>
          <div class="item-detalle">
            <span>${item.cantidad} x ${fmt(item.preciounitario)}</span>
            <span>${fmt(item.subtotal)}</span>
          </div>
          ${modHtml}
        </div>`;
    })
    .join('');

  const encabezadoHtml = encabezado
    ? `<div class="encabezado">${escapeHtml(encabezado)}</div>`
    : '';

  const tipoVentaTexto = tipodeventa
    ? (tipodeventa.toUpperCase() === 'MESA' && nombremesa && nombremesa.trim()
        ? `MESA: ${nombremesa.trim()}`
        : tipodeventa.toUpperCase())
    : '';
  const tipoVentaHtml = tipoVentaTexto
    ? `<div class="tipo-venta">${escapeHtml(tipoVentaTexto)}</div>`
    : '';

  const foliodateHtml =
    folioventa || fechadeventa
      ? `<div class="folio">${folioventa ? `Ticket #${escapeHtml(extractShortFolio(folioventa))}` : ''}</div>
         <div class="fecha">${fechadeventa ? escapeHtml(fechadeventa) : ''}</div>`
      : '';

  const descuentosHtml =
    descuentos && descuentos > 0
      ? `<div class="total-row"><span>Descuentos</span><span>-${fmt(descuentos)}</span></div>`
      : '';

  const impuestosHtml =
    impuestos && impuestos > 0
      ? `<div class="total-row"><span>IVA</span><span>${fmt(impuestos)}</span></div>`
      : '';

  const subtotalHtml =
    subtotal !== undefined
      ? `<div class="total-row"><span>Subtotal</span><span>${fmt(subtotal)}</span></div>`
      : '';

  // Referencia o cambio según forma de pago
  let pagoInfoHtml = `
    <div class="pago-row"><span>Pago:</span><span>${importerecibido !== undefined ? fmt(importerecibido) : escapeHtml(formadepago)}</span></div>
    <div class="pago-row"><span>Importe:</span><span>${fmt(importedepago)}</span></div>`;

  if (formadepago.toUpperCase() === 'TRANSFERENCIA' && referencia) {
    pagoInfoHtml += `<div class="pago-row"><span>Referencia:</span><span>${escapeHtml(referencia)}</span></div>`;
  } else if (formadepago.toUpperCase() === 'EFECTIVO' && cambio !== undefined) {
    pagoInfoHtml += `<div class="pago-row"><span>Cambio:</span><span>${fmt(cambio)}</span></div>`;
  }

  // Detalle de pagos mixtos
  if (formadepago.toUpperCase() === 'MIXTO' && detallesPagosMixtos && detallesPagosMixtos.length > 0) {
    pagoInfoHtml += `<hr class="divider" />`;
    pagoInfoHtml += `<div class="pago-row" style="font-weight:bold;"><span>Detalle de Pagos:</span></div>`;
    for (const dp of detallesPagosMixtos) {
      pagoInfoHtml += `<div class="pago-row"><span>${escapeHtml(dp.formadepago)}</span><span>${fmt(dp.importe)}</span></div>`;
      if (dp.referencia) {
        pagoInfoHtml += `<div class="pago-row" style="font-size:9px;"><span>Ref:</span><span>${escapeHtml(dp.referencia)}</span></div>`;
      }
    }
  }

  const telefonoPedidosHtml = telefonopedidos
    ? `<div class="telefono-pedidos">Tel. Pedidos: ${escapeHtml(telefonopedidos)}</div>`
    : '';

  const pieHtml = pie
    ? `<div class="pie">${escapeHtml(pie)}</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Recibo de Pago</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: ${fs}px;
      width: ${w};
      max-width: ${w};
      padding: 4mm 3mm;
      color: #000;
      background: #fff;
    }
    /* Todo el ticket de cobro en negrita */
    body, body * { font-weight: bold; }
    .center { text-align: center; }
    .tipo-venta {
      font-size: ${fsMd}px;
      text-align: center;
      margin-top: 4px;
    }
    .negocio {
      font-size: ${fsLg}px;
      font-weight: bold;
      text-align: center;
      margin-bottom: 2px;
    }
    .rfc, .direccion {
      font-size: ${fsSm}px;
      text-align: center;
      margin-bottom: 2px;
    }
    .encabezado {
      font-size: ${fsSm}px;
      text-align: center;
      margin: 4px 0;
      white-space: pre-wrap;
    }
    .folio {
      font-size: ${fsMd}px;
      text-align: center;
      font-weight: bold;
      margin-top: 4px;
    }
    .fecha {
      font-size: ${fsSm}px;
      text-align: center;
      margin-bottom: 4px;
    }
    .divider {
      border: none;
      border-top: 1px dashed #000;
      margin: 4px 0;
    }
    .item {
      margin: 3px 0;
    }
    .item-nombre {
      font-size: ${fs}px;
      font-weight: bold;
    }
    .item-detalle {
      display: flex;
      justify-content: space-between;
      font-size: ${fsMd}px;
      padding-left: 4px;
    }
    .mod {
      font-size: ${fsSm}px;
      padding-left: 8px;
      color: #555;
      font-style: italic;
    }
    .totales {
      margin-top: 4px;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      font-size: ${fsMd}px;
      padding: 1px 0;
    }
    .total-final {
      display: flex;
      justify-content: space-between;
      font-size: ${fsLg}px;
      font-weight: bold;
      padding: 2px 0;
    }
    .pago-section {
      margin-top: 4px;
    }
    .pago-row {
      display: flex;
      justify-content: space-between;
      font-size: ${fsMd}px;
      padding: 1px 0;
    }
    .pie {
      font-size: ${fsSm}px;
      text-align: center;
      margin-top: 6px;
      white-space: pre-wrap;
    }
    .telefono-pedidos {
      font-size: ${fsSm}px;
      text-align: center;
      margin-top: 4px;
    }
    ${getMediaPrintCss(cfg)}
  </style>
</head>
<body>
  <div class="negocio">${escapeHtml(nombredenegocio)}</div>
  ${rfc ? `<div class="rfc">${escapeHtml(rfc)}</div>` : ''}
  ${direccionfiscal ? `<div class="direccion">${escapeHtml(direccionfiscal)}</div>` : ''}
  ${encabezadoHtml}
  ${tipoVentaHtml}
  ${foliodateHtml}
  <hr class="divider" />
  ${itemsHtml}
  <hr class="divider" />
  <div class="totales">
    ${subtotalHtml}
    ${descuentosHtml}
    ${impuestosHtml}
    <hr class="divider" />
    <div class="total-final"><span>TOTAL</span><span>${fmt(total)}</span></div>
    <hr class="divider" />
  </div>
  <div class="pago-section">
    ${pagoInfoHtml}
  </div>
  ${telefonoPedidosHtml}
  ${pieHtml}
</body>
</html>`;
}

/**
 * Abre una ventana de impresión con el recibo.
 * @param datos  Datos del recibo
 * @param anchoPapel  Ancho de papel ('48mm' | '58mm' | '76mm' | '80mm' | 'A4'). Si no se indica
 *                    se usa el configurado en localStorage.
 */
export function imprimirRecibo(datos: DatosRecibo, anchoPapel?: string): void {
  const html = generarHtmlRecibo(datos, anchoPapel);
  const cfg = getPaperConfig(anchoPapel);
  const ventana = window.open('', '_blank', `width=${cfg.popupWidth},height=600`);
  if (!ventana) {
    alert('No se pudo abrir la ventana de impresión. Verifica que los pop-ups estén permitidos.');
    return;
  }
  ventana.document.write(html);
  ventana.document.close();
  ventana.focus();
  setTimeout(() => {
    ventana.print();
    ventana.close();
  }, 500);
}

/**
 * Genera el texto plano del recibo para enviar por WhatsApp
 */
export function generarTextoWhatsApp(datos: DatosRecibo): string {
  const {
    nombredenegocio,
    rfc,
    encabezado,
    folioventa,
    fechadeventa,
    items,
    subtotal,
    descuentos,
    impuestos,
    total,
    formadepago,
    importedepago,
    importerecibido,
    referencia,
    cambio,
    detallesPagosMixtos,
    telefonopedidos,
    pie,
  } = datos;

  const fmt = (n: number) => `$${Number(n).toFixed(2)}`;
  const linea = '────────────────';
  const RECEIPT_WIDTH = 18; // character width matching divider length

  const padRow = (label: string, value: string): string => {
    const spaces = Math.max(1, RECEIPT_WIDTH - label.length - value.length);
    return `${label}${' '.repeat(spaces)}${value}`;
  };

  // Split fechadeventa into date and time parts
  let fechaParte = fechadeventa || '';
  let horaParte = '';
  if (fechadeventa) {
    const spaceIdx = fechadeventa.lastIndexOf(' ');
    if (spaceIdx > -1) {
      fechaParte = fechadeventa.substring(0, spaceIdx);
      horaParte = fechadeventa.substring(spaceIdx + 1);
    }
  }

  let texto = `${nombredenegocio}\n`;
  if (rfc) texto += `RFC: ${rfc}\n`;
  if (encabezado) texto += `${encabezado}\n`;
  if (folioventa) texto += `Ticket #${extractShortFolio(folioventa)}\n`;
  if (fechadeventa) {
    if (horaParte) {
      texto += `${fechaParte}  ${horaParte}\n`;
    } else {
      texto += `${fechaParte}\n`;
    }
  }
  texto += `\n${linea}\n\n`;

  items.forEach((item) => {
    texto += `${item.nombreproducto}\n`;
    const detalle = `${item.cantidad} x ${fmt(item.preciounitario)}`;
    texto += `${padRow(detalle, fmt(item.subtotal))}\n`;
    if (item.moderadores) texto += `  _${item.moderadores}_\n`;
    texto += `\n`;
  });

  texto += `${linea}\n\n`;
  if (subtotal !== undefined) texto += `${padRow('Subtotal', fmt(subtotal))}\n`;
  if (descuentos && descuentos > 0) texto += `${padRow('Descuento', `-${fmt(descuentos)}`)}\n`;
  if (impuestos && impuestos > 0) texto += `${padRow('IVA', fmt(impuestos))}\n`;
  texto += `${padRow('TOTAL', fmt(total))}\n`;
  texto += `\n${linea}\n\n`;

  texto += `Pago: ${importerecibido !== undefined ? fmt(importerecibido) : formadepago}  ${fmt(importedepago)}\n`;
  if (formadepago.toUpperCase() === 'TRANSFERENCIA' && referencia) {
    texto += `Referencia: ${referencia}\n`;
  } else if (formadepago.toUpperCase() === 'EFECTIVO' && cambio !== undefined) {
    texto += `Cambio: ${fmt(cambio)}\n`;
  }

  // Detalle de pagos mixtos
  if (formadepago.toUpperCase() === 'MIXTO' && detallesPagosMixtos && detallesPagosMixtos.length > 0) {
    texto += `\n${linea}\n`;
    texto += `Detalle de Pagos:\n`;
    for (const dp of detallesPagosMixtos) {
      texto += `${padRow(dp.formadepago, fmt(dp.importe))}\n`;
      if (dp.referencia) {
        texto += `  Ref: ${dp.referencia}\n`;
      }
    }
  }

  if (telefonopedidos) texto += `\nTel. Pedidos: ${telefonopedidos}\n`;
  if (pie) texto += `\n${pie}\n`;

  return texto;
}

/**
 * Abre la app de WhatsApp con el texto del recibo (sin abrir WhatsApp Web)
 */
export function enviarReciboWhatsApp(datos: DatosRecibo): void {
  const texto = generarTextoWhatsApp(datos);
  // Desactivar temporalmente la advertencia de beforeunload para evitar
  // el mensaje "se perderán los cambios" al abrir WhatsApp tras cobrar
  setSkipBeforeUnload(true);
  window.location.href = `whatsapp://send?text=${encodeURIComponent(texto)}`;
  // Cancelar timeout previo si existe para evitar conflictos
  if (whatsappTimeoutId !== null) {
    clearTimeout(whatsappTimeoutId);
  }
  // Restaurar la protección después de un breve retardo
  // (el protocolo whatsapp:// abre la app nativa sin descargar la página)
  whatsappTimeoutId = setTimeout(() => {
    setSkipBeforeUnload(false);
    whatsappTimeoutId = null;
  }, WHATSAPP_NAVIGATION_DELAY_MS);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
