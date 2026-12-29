import type { PaymentMethod } from "@/lib/format";

export type ParsedOrderItem = {
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  notes: string | null;
};

export type ParsedWhatsAppOrder = {
  items: ParsedOrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  fulfillment: "delivery" | "pickup";
  customerName: string | null;
  customerPhone: string | null;
  neighborhood: string | null;
  address: string | null;
  paymentMethod: PaymentMethod;
  paymentRaw: string | null;
  locationSlug: "calle-76" | "calle-82" | null;
  rawText: string;
};

function parseCopNumber(raw: string | null | undefined): number {
  if (!raw) return 0;
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number.parseInt(digits, 10) : 0;
}

function mapPaymentMethod(raw: string | null | undefined): PaymentMethod {
  const s = (raw ?? "").toLowerCase();
  if (s.includes("nequi")) return "nequi";
  if (s.includes("daviplata")) return "daviplata";
  if (s.includes("efectivo") || s.includes("cash") || s.includes("contraentrega")) {
    return "cash";
  }
  if (
    s.includes("link") ||
    s.includes("tarjeta") ||
    s.includes("wompi") ||
    s.includes("bold") ||
    s.includes("online")
  ) {
    return "payment_link";
  }
  // Transferencia / Bancolombia por defecto
  return "bancolombia";
}

function detectLocationSlug(text: string): "calle-76" | "calle-82" | null {
  if (/sede\s*(?:calle\s*)?82|calle\s*82/i.test(text)) return "calle-82";
  if (/sede\s*(?:calle\s*)?76|calle\s*76/i.test(text)) return "calle-76";
  return null;
}

/**
 * Parsea el mensaje estructurado de pedido que genera la web amangocol.com al
 * redirigir al cliente a WhatsApp. Devuelve null si el mensaje no es un pedido.
 */
export function parseAmangoWhatsAppOrder(
  text: string,
): ParsedWhatsAppOrder | null {
  if (!text) return null;
  const normalized = text.replace(/\r\n/g, "\n");

  // Señales claras de un mensaje de pedido de amangocol.com
  const hasOrderHeader =
    /\*?\s*MI PEDIDO\s*:?\s*\*?/i.test(normalized) ||
    (/\bSubtotal\s*:/i.test(normalized) && /\bTOTAL\s*:/i.test(normalized));

  if (!hasOrderHeader) return null;

  // 1. Extraer bloque de productos entre "MI PEDIDO:" y "RESUMEN:" / línea separadora
  const pedidoStartMatch = normalized.match(/\*?\s*MI PEDIDO\s*:?\s*\*?/i);
  const resumenMatch = normalized.match(/\*?\s*RESUMEN\s*:?\s*\*?/i);

  const itemsBlock = pedidoStartMatch
    ? normalized.slice(
        (pedidoStartMatch.index ?? 0) + pedidoStartMatch[0].length,
        resumenMatch?.index ?? normalized.length,
      )
    : normalized;

  const items: ParsedOrderItem[] = [];
  // Cada ítem: `1. *Nombre* ... Cantidad: N ... Subtotal: $ 14.000`
  const itemRegex =
    /(\d+)\.\s*\*([^*]+)\*([\s\S]*?)(?=(?:\n\s*\d+\.\s*\*|\s+\d+\.\s*\*|─{3,}|-{3,}|RESUMEN|$))/gi;

  let m: RegExpExecArray | null;
  while ((m = itemRegex.exec(itemsBlock)) !== null) {
    const name = m[2].trim();
    const detail = m[3] ?? "";

    const qtyMatch = detail.match(/Cantidad\s*:\s*(\d+)/i);
    const quantity = qtyMatch ? Math.max(1, Number.parseInt(qtyMatch[1], 10)) : 1;

    const subMatch = detail.match(/Subtotal\s*:\s*\$?\s*([\d.,]+)/i);
    const subtotal = subMatch ? parseCopNumber(subMatch[1]) : 0;

    // Notas de personalización (líneas o segmentos con `• ...`)
    const bulletMatches = Array.from(detail.matchAll(/•\s*([^•\n]+)/g))
      .map((b) => b[1].replace(/Subtotal\s*:[\s\S]*$/i, "").trim())
      .filter(Boolean);

    const unitPrice = quantity > 0 ? Math.round(subtotal / quantity) : subtotal;

    if (name) {
      items.push({
        name,
        quantity,
        unitPrice,
        subtotal,
        notes: bulletMatches.length > 0 ? bulletMatches.join(" · ") : null,
      });
    }
  }

  // 2. Extraer sección RESUMEN
  const entregaMatch = normalized.match(/\*?\s*ENTREGA\s*:?\s*\*?/i);
  const resumenBlock = resumenMatch
    ? normalized.slice(
        resumenMatch.index ?? 0,
        entregaMatch?.index ?? normalized.length,
      )
    : normalized;

  const subResMatch = resumenBlock.match(/Subtotal\s*:\s*\$?\s*([\d.,]+)/i);
  const domResMatch = resumenBlock.match(
    /Domicilio(?:\s*\(([^)]+)\))?\s*:\s*\$?\s*([\d.,]+)/i,
  );
  const totalResMatch = resumenBlock.match(
    /(?:^|[^\w])\*?\s*\bTOTAL\s*:\s*\$?\s*([\d.,]+)\s*\*?/i,
  );

  const itemsSubtotal = items.reduce((s, it) => s + it.subtotal, 0);
  const subtotal = subResMatch
    ? parseCopNumber(subResMatch[1])
    : itemsSubtotal;
  const deliveryFee = domResMatch ? parseCopNumber(domResMatch[2]) : 0;
  const total = totalResMatch
    ? parseCopNumber(totalResMatch[1])
    : subtotal + deliveryFee;

  // Si no se encontró ni ítems ni total, no es un pedido parseable
  if (items.length === 0 && total <= 0) return null;

  // 3. Extraer sección ENTREGA y PAGO
  const modalidadMatch = normalized.match(/Modalidad\s*:\s*([^\n]+?)(?=\s+Nombre\s*:|\n|$)/i);
  const modalidadRaw = modalidadMatch?.[1]?.trim() ?? "";
  const fulfillment: "delivery" | "pickup" =
    /recog|tienda|local|sede/i.test(modalidadRaw) && !/domicilio/i.test(modalidadRaw)
      ? "pickup"
      : "delivery";

  const nombreMatch = normalized.match(
    /Nombre\s*:\s*([^\n]+?)(?=\s+Celular\s*:|\n|$)/i,
  );
  const celularMatch = normalized.match(
    /Celular\s*:\s*([+\d\s-]+?)(?=\s+Barrio\s*:|\s+Direcci|\n|$)/i,
  );
  const barrioMatch = normalized.match(
    /Barrio\s*:\s*([^\n]+?)(?=\s+Direcci|\n|$)/i,
  );
  const dirMatch = normalized.match(
    /Direcci[oó]n(?:\/Ref)?\s*:\s*([^\n]+?)(?=\s+[^a-zA-Z0-9\s#.,-]*\s*\*?\s*PAGO\s*:|\n|$)/i,
  );
  const pagoMatch = normalized.match(
    /\*?\s*PAGO\s*:?\s*\*?\s*([^\n]+?)(?=\s+[^a-zA-Z0-9\s]*\s*Sede que atender|\n|$)/i,
  );

  const neighborhood =
    barrioMatch?.[1]?.trim() || domResMatch?.[1]?.trim() || null;
  const address = dirMatch?.[1]?.trim() || null;
  const paymentRaw = pagoMatch?.[1]?.replace(/^\*\s*|\s*\*$/g, "").trim() || null;
  const customerName = nombreMatch?.[1]?.trim() || null;
  const customerPhone = celularMatch?.[1]?.replace(/\s+/g, "").trim() || null;

  return {
    items,
    subtotal,
    deliveryFee: fulfillment === "pickup" ? 0 : deliveryFee,
    total: fulfillment === "pickup" ? subtotal : total,
    fulfillment,
    customerName,
    customerPhone,
    neighborhood,
    address,
    paymentMethod: mapPaymentMethod(paymentRaw),
    paymentRaw,
    locationSlug: detectLocationSlug(normalized),
    rawText: text,
  };
}
