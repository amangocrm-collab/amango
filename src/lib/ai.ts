import "server-only";
import { createGateway, gateway, type GatewayModelId } from "ai";

// Cliente de Vercel AI Gateway solo para el servidor.
// En local usa AI_GATEWAY_API_KEY (.env.local); en Vercel usa OIDC si no hay clave.
export function getAiModel(modelId: GatewayModelId) {
  const apiKey = process.env.AI_GATEWAY_API_KEY;
  if (apiKey) {
    const provider = createGateway({ apiKey });
    return provider(modelId);
  }
  return gateway(modelId);
}
