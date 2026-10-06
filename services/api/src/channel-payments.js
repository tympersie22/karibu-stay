import { bindingFor, createChannex, ChannelProviderError } from "./channex.js";
import { settlement, decimalUnits, roundRatio } from "./money.js";
const check = (v, code) => {
  if (!v) throw new Error(code);
};
export function paymentReceipt(receipt, operation) {
  check(
    receipt && receipt.currency === operation.currency,
    "payment_unconfirmed",
  );
  check(
    ["charged", "refunded"].includes(receipt.status),
    "payment_unconfirmed",
  );
  if (operation.kind === "refund")
    check(receipt.id === operation.provider_payment_id, "payment_unconfirmed");
  const transactions = receipt.transactions
    .filter(
      (t) =>
        t.type === operation.kind &&
        t.currency === operation.currency &&
        decimalUnits(t.amount, 2, check) ===
          decimalUnits(operation.amount, 2, check),
    )
    .sort((a, b) => Date.parse(b.inserted_at) - Date.parse(a.inserted_at));
  check(
    transactions.length > 0 && typeof transactions[0].id === "string",
    "payment_unconfirmed",
  );
  return { paymentId: receipt.id, transactionId: transactions[0].id };
}
export function createChannelPayments({
  pool,
  tx,
  access,
  send,
  json,
  id,
  assert,
  choice,
  amount,
  ApiError,
  providerFactory = createChannex,
}) {
  return async function handle(req, res, parts, pid, subject) {
    if (parts[3] !== "channel-payments") return false;
    await access(pool, pid, subject, "finance");
    const connection = (
      await pool.query(
        "SELECT * FROM channel_connections WHERE property_id=$1",
        [pid],
      )
    ).rows[0];
    const binding = bindingFor(pid, connection);
    const ready = !!(
      connection?.sync_enabled &&
      binding?.paymentsEnabled === true &&
      binding?.paymentProviderId &&
      (connection.environment === "staging" || binding.certified === true)
    );
    if (req.method === "GET" && parts.length === 4) {
      await pool.query(
        "UPDATE channel_payment_operations SET status='uncertain',error_code='payment_interrupted' WHERE property_id=$1 AND status='submitting' AND created_at<now()-interval '2 minutes'",
        [pid],
      );
      const operations = (
        await pool.query(
          "SELECT id,channel_booking_id,reservation_id,kind,amount,currency,status,reason,error_code,created_at,provider_payment_id,ledger_entry_id FROM channel_payment_operations WHERE property_id=$1 ORDER BY created_at DESC LIMIT 100",
          [pid],
        )
      ).rows;
      return send(res, 200, {
        ready,
        provider: "Channex Payments",
        operations,
      });
    }
    if (req.method !== "POST" || !["charge", "refund"].includes(parts[4]))
      throw new ApiError(404, "not_found");
    if (!ready) throw new ApiError(409, "payments_not_enabled");
    const body = await json(req),
      requestKey = id(req.headers["idempotency-key"]),
      kind = parts[4];
    assert(
      typeof body.reason === "string" &&
        body.reason.trim().length >= 3 &&
        body.reason.length <= 300,
      "invalid_reason",
    );
    const prepared = await tx(async (db) => {
      await access(db, pid, subject, "finance");
      const existing = (
        await db.query(
          "SELECT * FROM channel_payment_operations WHERE property_id=$1 AND request_key=$2",
          [pid, requestKey],
        )
      ).rows[0];
      if (existing) return { operation: existing, replayed: true };
      let booking, reservation, parent, conversion;
      if (kind === "charge") {
        booking = (
          await db.query(
            "SELECT * FROM channel_bookings WHERE id=$1 AND connection_id=$2 AND state='imported' FOR UPDATE",
            [id(body.booking_id), connection.id],
          )
        ).rows[0];
        if (!booking) throw new ApiError(404, "not_found");
        assert(
          booking.payload.payment_collect !== "ota",
          "payment_collected_by_ota",
        );
        const rooms = (
          await db.query(
            "SELECT r.* FROM channel_booking_rooms l JOIN reservations r ON r.id=l.reservation_id WHERE l.channel_booking_id=$1 AND l.active FOR UPDATE OF r",
            [booking.id],
          )
        ).rows;
        if (rooms.length !== 1)
          throw new ApiError(409, "payment_allocation_required");
        reservation = rooms[0];
        assert(
          body.currency === booking.payload.currency,
          "booking_currency_mismatch",
        );
        conversion = settlement(body, { assert, choice, amount });
        const pending = (
          await db.query(
            "SELECT 1 FROM channel_payment_operations WHERE reservation_id=$1 AND status IN ('submitting','uncertain') LIMIT 1",
            [reservation.id],
          )
        ).rowCount;
        if (pending) throw new ApiError(409, "payment_pending_review");
        const balance = Number(
          (
            await db.query(
              "SELECT COALESCE(SUM(amount_tzs),0) AS value FROM folio_entries WHERE reservation_id=$1",
              [reservation.id],
            )
          ).rows[0].value,
        );
        assert(conversion.amountTzs <= balance, "payment_exceeds_balance");
      } else {
        parent = (
          await db.query(
            "SELECT * FROM channel_payment_operations WHERE id=$1 AND property_id=$2 AND kind='charge' AND status='succeeded' FOR UPDATE",
            [id(body.payment_id), pid],
          )
        ).rows[0];
        if (!parent) throw new ApiError(404, "not_found");
        booking = (
          await db.query(
            "SELECT * FROM channel_bookings WHERE id=$1 AND connection_id=$2",
            [parent.channel_booking_id, connection.id],
          )
        ).rows[0];
        if (!booking) throw new ApiError(404, "not_found");
        reservation = { id: parent.reservation_id };
        await db.query("SELECT id FROM folio_entries WHERE id=$1 FOR UPDATE", [
          parent.ledger_entry_id,
        ]);
        const uncertain = (
          await db.query(
            "SELECT 1 FROM channel_payment_operations WHERE parent_id=$1 AND status IN ('submitting','uncertain')",
            [parent.id],
          )
        ).rowCount;
        if (uncertain) throw new ApiError(409, "payment_pending_review");
        conversion = settlement(
          {
            amount: body.amount,
            currency: parent.currency,
            tzs_per_unit: parent.tzs_per_unit,
          },
          { assert, choice, amount },
        );
        const prior = (
          await db.query(
            `SELECT COALESCE(SUM(COALESCE(f.original_amount,f.amount_tzs)),0) original,COALESCE(SUM(f.amount_tzs),0) tzs
          FROM refund_records r JOIN folio_entries f ON f.id=r.refund_entry_id WHERE r.payment_entry_id=$1`,
            [parent.ledger_entry_id],
          )
        ).rows[0];
        const maximum = decimalUnits(parent.amount, 2, assert),
          refunded = decimalUnits(prior.original, 2, assert);
        assert(
          conversion.minorUnits + refunded <= maximum,
          "refund_exceeds_payment",
        );
        conversion.amountTzs =
          conversion.minorUnits + refunded === maximum
            ? Number(parent.amount_tzs) - Number(prior.tzs)
            : Number(
                roundRatio(
                  BigInt(parent.amount_tzs) * conversion.minorUnits,
                  maximum,
                ),
              );
        assert(
          conversion.amountTzs > 0 &&
            conversion.amountTzs + Number(prior.tzs) <=
              Number(parent.amount_tzs),
          "refund_exceeds_payment",
        );
      }
      const operation = (
        await db.query(
          `INSERT INTO channel_payment_operations(property_id,connection_id,channel_booking_id,reservation_id,kind,parent_id,request_key,amount,currency,tzs_per_unit,amount_tzs,status,provider_payment_id,reason,created_by)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'submitting',$12,$13,$14) RETURNING *`,
          [
            pid,
            connection.id,
            booking.id,
            reservation.id,
            kind,
            parent?.id || null,
            requestKey,
            conversion.originalAmount,
            conversion.currency,
            conversion.rate,
            conversion.amountTzs,
            parent?.provider_payment_id || null,
            body.reason.trim(),
            subject,
          ],
        )
      ).rows[0];
      return { operation, booking, parent, replayed: false };
    });
    if (prepared.replayed)
      return send(res, 200, { operation: prepared.operation, replayed: true });
    const op = prepared.operation;
    try {
      const payload =
        kind === "charge"
          ? {
              booking_id: prepared.booking.booking_id,
              payment_provider_id: binding.paymentProviderId,
              amount: op.amount,
              description: `Karibu ${op.id}`,
            }
          : { payment_id: op.provider_payment_id, amount: op.amount };
      const receipt = paymentReceipt(
        await providerFactory(binding).payment(
          kind,
          prepared.booking.booking_id,
          payload,
        ),
        op,
      );
      await tx(async (db) => {
        const current = (
          await db.query(
            "SELECT * FROM channel_payment_operations WHERE id=$1 FOR UPDATE",
            [op.id],
          )
        ).rows[0];
        if (current.ledger_entry_id) return;
        const entry = (
          await db.query(
            `INSERT INTO folio_entries(property_id,reservation_id,kind,amount_tzs,description,payment_method,external_reference,created_by_subject,request_key,settlement_currency,original_amount,tzs_per_unit)
          VALUES($1,$2,$3,$4,$5,'card_external',$6,$7,$8,$9,$10,$11) RETURNING id`,
            [
              pid,
              op.reservation_id,
              kind === "charge" ? "payment" : "refund",
              kind === "charge"
                ? -Number(op.amount_tzs)
                : Number(op.amount_tzs),
              op.reason,
              receipt.transactionId,
              subject,
              op.request_key,
              op.currency,
              kind === "charge" ? `-${op.amount}` : op.amount,
              op.tzs_per_unit,
            ],
          )
        ).rows[0];
        if (kind === "refund")
          await db.query(
            "INSERT INTO refund_records(property_id,payment_entry_id,refund_entry_id,reason) VALUES($1,$2,$3,$4)",
            [pid, prepared.parent.ledger_entry_id, entry.id, op.reason],
          );
        await db.query(
          "UPDATE channel_payment_operations SET status='succeeded',provider_payment_id=$2,provider_transaction_id=$3,ledger_entry_id=$4,completed_at=now() WHERE id=$1",
          [op.id, receipt.paymentId, receipt.transactionId, entry.id],
        );
        await db.query(
          `INSERT INTO audit_events(property_id,actor_subject,action,entity_type,entity_id,details) VALUES($1,$2,$3,'channel_payment',$4,$5)`,
          [
            pid,
            subject,
            `channel.payment_${kind}`,
            op.id,
            { transaction_id: receipt.transactionId },
          ],
        );
      });
    } catch (error) {
      const declined =
        error instanceof ChannelProviderError &&
        error.code === "provider_access_denied";
      await pool.query(
        "UPDATE channel_payment_operations SET status=$2,error_code=$3,completed_at=now() WHERE id=$1 AND ledger_entry_id IS NULL",
        [
          op.id,
          declined ? "declined" : "uncertain",
          declined ? "provider_access_denied" : "payment_unconfirmed",
        ],
      );
    }
    const final = (
      await pool.query("SELECT * FROM channel_payment_operations WHERE id=$1", [
        op.id,
      ])
    ).rows[0];
    return send(res, 200, { operation: final });
  };
}
