// Property-bound Channex adapter. Provider bodies and keys never escape through errors.
// Keys are bound server-side to one local + remote property and never sent to the browser.
export class ChannelProviderError extends Error {
  constructor(code, retryable = false) {
    super(code);
    this.code = code;
    this.retryable = retryable;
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
  async function request(path, params = {}, payload) {
    const url = new URL(`/api/v1/${path}`, origin);
    Object.entries(params).forEach(([k, v]) =>
      url.searchParams.set(k, String(v)),
    );
    let response;
    try {
      response = await fetcher(url, {
        headers: {
          "user-api-key": binding.apiKey,
          accept: "application/json",
          ...(payload !== undefined
            ? { "content-type": "application/json" }
            : {}),
        },
        ...(payload !== undefined
          ? { method: "POST", body: JSON.stringify(payload) }
          : {}),
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new ChannelProviderError("provider_unreachable", true);
    }
    if (!response.ok)
      throw new ChannelProviderError(
        response.status === 429
          ? "provider_rate_limited"
          : [401, 403].includes(response.status)
            ? "provider_access_denied"
            : "provider_request_failed",
        response.status === 429 || response.status >= 500,
      );
    // Never propagate provider response bodies; they can contain credential or guest details.
    let body;
    try {
      body = await response.json();
    } catch {
      throw new ChannelProviderError("provider_invalid_response");
    }
    if (!body || body.errors)
      throw new ChannelProviderError("provider_invalid_response");
    return body;
  }
  const get = (path, params) => request(path, params);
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
  const scoped = (row) => {
    const property =
      row?.attributes?.property_id ?? row?.relationships?.property?.data?.id;
    if (property !== binding.propertyId)
      throw new ChannelProviderError("provider_property_mismatch");
    return row;
  };
  return {
    async payment(kind, bookingId, payload) {
      if (!["charge", "refund"].includes(kind))
        throw new ChannelProviderError("invalid_payment_action");
      const response = await request(
        `bookings/${encodeURIComponent(bookingId)}/${kind}_payment`,
        {},
        payload,
      );
      if (response.success !== true || !response.data?.attributes)
        throw new ChannelProviderError("payment_unconfirmed");
      const a = response.data.attributes;
      return {
        id: response.data.id,
        currency: a.currency,
        status: a.status,
        transactions: (a.transactions || []).map((t) => ({
          id: t.id,
          type: t.type,
          currency: t.currency,
          amount: t.amount,
          inserted_at: t.inserted_at,
        })),
      };
    },
    async publish(kind, values) {
      if (
        !["availability", "restrictions"].includes(kind) ||
        !values.length ||
        values.some((v) => v.property_id !== binding.propertyId)
      )
        throw new ChannelProviderError("provider_property_mismatch");
      const result = await request(kind, {}, { values });
      if (
        result.meta?.warnings?.length ||
        !Array.isArray(result.data) ||
        !result.data.length
      )
        throw new ChannelProviderError("provider_partial_rejection");
      return result.data.map((task) => task.id);
    },
    async feed() {
      const result = await get("booking_revisions/feed", {
        "filter[property_id]": binding.propertyId,
        "order[inserted_at]": "asc",
        "pagination[limit]": 100,
      });
      if (!Array.isArray(result.data))
        throw new ChannelProviderError("provider_invalid_response");
      return result.data.map(scoped);
    },
    async acknowledge(revisionId) {
      await request(
        `booking_revisions/${encodeURIComponent(revisionId)}/ack`,
        {},
        {},
      );
    },
    async webhooks() {
      const result = await get("webhooks", { "pagination[limit]": 100 });
      return (result.data || []).filter(
        (row) =>
          (row.attributes?.property_id ??
            row.relationships?.property?.data?.id) === binding.propertyId,
      );
    },
    async registerWebhook(callback, secret) {
      const existing = (await this.webhooks()).find(
        (row) =>
          row.attributes.callback_url === callback &&
          row.attributes.is_active &&
          row.attributes.headers?.["X-Channex-Webhook-Secret"] === secret,
      );
      if (existing) return existing.id;
      const result = await request(
        "webhooks",
        {},
        {
          webhook: {
            property_id: binding.propertyId,
            callback_url: callback,
            event_mask: "booking;message;sync_error",
            send_data: false,
            is_active: true,
            headers: { "X-Channex-Webhook-Secret": secret },
          },
        },
      );
      return result.data.id;
    },
    async threads(page = 1) {
      const result = await get("message_threads", {
        "filter[property_id]": binding.propertyId,
        "pagination[page]": page,
        "pagination[limit]": 100,
      });
      if (!Array.isArray(result.data))
        throw new ChannelProviderError("provider_invalid_response");
      return result.data.map(scoped);
    },
    async messages(threadId, page = 1) {
      const result = await get(
        `message_threads/${encodeURIComponent(threadId)}/messages`,
        { "pagination[page]": page, "pagination[limit]": 100 },
      );
      if (!Array.isArray(result.data))
        throw new ChannelProviderError("provider_invalid_response");
      return result.data;
    },
    async sendMessage(threadId, message) {
      const result = await request(
        `message_threads/${encodeURIComponent(threadId)}/messages`,
        {},
        { message: { message } },
      );
      if (!result.data?.id)
        throw new ChannelProviderError("provider_invalid_response");
      return result.data.id;
    },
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
