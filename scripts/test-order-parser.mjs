import assert from "node:assert/strict";

// Prueba rápida del parser de pedidos de amangocol.com (con saltos de línea y en 1 línea)
const MULTILINE_SAMPLE = `¡Hola Amango! 🥭 Quiero hacer un pedido a Sede 82:

🛒 *MI PEDIDO:*

1. *Limonada de mango*
   Cantidad: 1
   • Sin tajín
   Subtotal: $ 14.000

─────────────────────
💰 *RESUMEN:*
Subtotal: $ 14.000
Domicilio (Villa Santos): $ 9.000
*TOTAL: $ 23.000*

📍 *ENTREGA:*
Modalidad: Domicilio 🛵
Nombre: rodrigo
Celular: 3162423358
Barrio: Villa Santos
Dirección/Ref: calle 109#49e-87

💳 *PAGO:* Transferencia

🏪 Sede que atenderá: Sede 82 (Calle 82 #44-47, Barranquilla)

¡Gracias! 💛`;

const FLAT_SAMPLE = `¡Hola Amango!  Quiero hacer un pedido a Sede 82:  *MI PEDIDO:* 1. *Limonada de mango* Cantidad: 1 • Sin tajín Subtotal: $ 14.000 ─────────────────────  *RESUMEN:* Subtotal: $ 14.000 Domicilio (Villa Santos): $ 9.000 *TOTAL: $ 23.000*  *ENTREGA:* Modalidad: Domicilio  Nombre: rodrigo Celular: 3162423358 Barrio: Villa Santos Dirección/Ref: calle 109#49e-87  *PAGO:* Transferencia  Sede que atenderá: Sede 82 (Calle 82 #44-47, Barranquilla) ¡Gracias! `;

const MULTI_ITEM_SAMPLE = `¡Hola Amango! Quiero hacer un pedido a Sede 76:
*MI PEDIDO:*
1. *Mangolada Grande*
   Cantidad: 2
   • Extra limón
   • Con pimienta
   Subtotal: $ 36.000
2. *Chamoyada*
   Cantidad: 1
   Subtotal: $ 24.000
─────────────────────
*RESUMEN:*
Subtotal: $ 60.000
Domicilio (El Prado): $ 5.000
*TOTAL: $ 65.000*
*ENTREGA:*
Modalidad: Domicilio
Nombre: Camila
Celular: 3004128890
Barrio: El Prado
Dirección/Ref: Cra 53 #76-20
*PAGO:* Nequi`;

// Importamos vía tsx/transpile o regex test usando node --experimental-strip-types (Node 24!)
const { parseAmangoWhatsAppOrder } = await import("../src/lib/order-parser.ts");

for (const [label, sample] of [
  ["multiline", MULTILINE_SAMPLE],
  ["single-line", FLAT_SAMPLE],
]) {
  const res = parseAmangoWhatsAppOrder(sample);
  assert.ok(res, `Debe parsear ${label}`);
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].name, "Limonada de mango");
  assert.equal(res.items[0].quantity, 1);
  assert.equal(res.items[0].unitPrice, 14000);
  assert.equal(res.items[0].notes, "Sin tajín");
  assert.equal(res.subtotal, 14000);
  assert.equal(res.deliveryFee, 9000);
  assert.equal(res.total, 23000);
  assert.equal(res.fulfillment, "delivery");
  assert.equal(res.customerName, "rodrigo");
  assert.equal(res.customerPhone, "3162423358");
  assert.equal(res.neighborhood, "Villa Santos");
  assert.equal(res.address, "calle 109#49e-87");
  assert.equal(res.paymentMethod, "bancolombia");
  assert.equal(res.locationSlug, "calle-82");
  console.log(`OK · ${label}`);
}

const multi = parseAmangoWhatsAppOrder(MULTI_ITEM_SAMPLE);
assert.ok(multi);
assert.equal(multi.items.length, 2);
assert.equal(multi.items[0].unitPrice, 18000);
assert.equal(multi.items[0].notes, "Extra limón · Con pimienta");
assert.equal(multi.items[1].name, "Chamoyada");
assert.equal(multi.total, 65000);
assert.equal(multi.paymentMethod, "nequi");
assert.equal(multi.locationSlug, "calle-76");
console.log("OK · multi-item");

assert.equal(parseAmangoWhatsAppOrder("Hola buenas tardes, tienen mangolada?"), null);
console.log("OK · mensaje normal ignorado");
