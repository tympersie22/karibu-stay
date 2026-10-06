// Strictly read-only adapter for property verification and mapping discovery.
// Keys are bound server-side to one local + remote property and never sent to the browser.
export class ChannelProviderError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
export function bindingFor(
  propertyId,
  connection,
  raw = process.env.CHANNEX_BINDINGS_JSON,
) {
  try {
    const binding = JSON.parse(raw || "{}")[propertyId];
    if (
      !binding ||
      typeof binding.apiKey !== "string" ||
      !binding.apiKey.trim() ||
      binding.propertyId !== connection?.external_property_id ||
      binding.environment !== connection?.environment
    )
      return null;
    return binding;
  } catch {
    return null;
  }
}
export function createChannex(binding, fetcher = fetch) {
  if (!binding || !["staging", "production"].includes(binding.environment))
    throw new ChannelProviderError("provider_not_configured");
  const origin =
    binding.environment === "production"
      ? "https://app.channex.io"
      : "https://staging.channex.io";
  async function get(path, params = {}) {
    const url = new URL(`/api/v1/${path}`, origin);
    Object.entries(params).forEach(([k, v]) =>
      url.searchParams.set(k, String(v)),
    );
    let response;
    try {
      response = await fetcher(url, {
        headers: { "user-api-key": binding.apiKey, accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new ChannelProviderError("provider_unreachable");
    }
    if (!response.ok)
      throw new ChannelProviderError(
        response.status === 429
          ? "provider_rate_limited"
          : [401, 403].includes(response.status)
            ? "provider_access_denied"
            : "provider_request_failed",
      );
    // Never propagate provider response bodies; they can contain credential or guest details.
    let body;
    try {
      body = await response.json();
    } catch {
      throw new ChannelProviderError("provider_invalid_response");
    }
    if (!body || body.errors || !body.data)
      throw new ChannelProviderError("provider_invalid_response");
    return body;
  }
  async function list(resource) {
    const results = [];
    for (let page = 1; page <= 20; page++) {
      const body = await get(resource, {
        "filter[property_id]": binding.propertyId,
        "pagination[page]": page,
        "pagination[limit]": 100,
      });
      if (!Array.isArray(body.data))
        throw new ChannelProviderError("provider_invalid_response");
      for (const row of body.data) {
        const a = row.attributes;
        const remoteProperty =
          row.relationships?.property?.data?.id ?? a?.property_id;
        if (
          !a ||
          remoteProperty !== binding.propertyId ||
          (a.property_id && a.property_id !== binding.propertyId) ||
          typeof row.id !== "string" ||
          typeof a.title !== "string"
        )
          throw new ChannelProviderError("provider_property_mismatch");
        results.push({
          id: row.id,
          title: a.title.slice(0, 150),
          room_type_id:
            row.relationships?.room_type?.data?.id ?? a.room_type_id,
          currency: a.currency,
        });
      }
      if (body.data.length < 100 || results.length >= Number(body.meta?.total))
        return results;
    }
    throw new ChannelProviderError("provider_catalog_too_large");
  }
  return {
    async catalog() {
      const property = await get(
        `properties/${encodeURIComponent(binding.propertyId)}`,
      );
      if (property.data.id !== binding.propertyId)
        throw new ChannelProviderError("provider_property_mismatch");
      const [room_types, rate_plans] = await Promise.all([
        list("room_types"),
        list("rate_plans"),
      ]);
      return { room_types, rate_plans };
    },
  };
}
