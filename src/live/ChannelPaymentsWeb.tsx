import { useState } from "react";
import { useAuth } from "@clerk/expo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { WorkspaceIcon as Icon } from "./WorkspaceIcon";
type Operation = {
  id: string;
  reservation_id: string;
  kind: string;
  amount: string;
  currency: string;
  status: string;
  reason: string;
  created_at: string;
  provider_payment_id: string | null;
};
type BookingChoice = {
  id: string;
  state: string;
  reference: string;
  payload: {
    currency: string;
    payment_collect: string;
    customer: { name: string };
  };
};
export function ChannelPaymentsWeb({
  base,
  propertyId,
  locale,
  bookings,
}: {
  base: string;
  propertyId: string;
  locale: "en" | "sw";
  bookings: BookingChoice[];
}) {
  const { getToken } = useAuth(),
    qc = useQueryClient(),
    t = (en: string, sw: string) => (locale === "sw" ? sw : en);
  const query = useQuery({
    queryKey: ["channel-payments", propertyId],
    queryFn: () =>
      api<{ ready: boolean; operations: Operation[] }>(
        getToken,
        `${base}/channel-payments`,
      ),
    refetchInterval: 15000,
  });
  const [action, setAction] = useState<"charge" | "refund">("charge"),
    [target, setTarget] = useState(""),
    [value, setValue] = useState(""),
    [rate, setRate] = useState(""),
    [reason, setReason] = useState(""),
    [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [result, setResult] = useState("");
  const changed = () => {
    setRequestKey(crypto.randomUUID());
    setResult("");
  };
  const currency =
    action === "charge"
      ? bookings.find((b) => b.id === target)?.payload.currency
      : query.data?.operations.find((o) => o.id === target)?.currency;
  const mutation = useMutation({
    mutationFn: () =>
      api<{ operation: Operation }>(
        getToken,
        `${base}/channel-payments/${action}`,
        {
          method: "POST",
          requestKey,
          body: {
            [action === "charge" ? "booking_id" : "payment_id"]: target,
            amount: value,
            currency,
            tzs_per_unit: currency === "TZS" ? "1" : rate,
            reason,
          },
        },
      ),
    onSuccess: (r) => {
      setResult(r.operation.status);
      void qc.invalidateQueries({ queryKey: ["channel-payments", propertyId] });
      if (r.operation.status === "succeeded") {
        setRequestKey(crypto.randomUUID());
        setValue("");
        setReason("");
      }
    },
  });
  if (query.isPending)
    return (
      <p role="status">
        {t("Checking payment connection…", "Tunakagua muunganisho wa malipo…")}
      </p>
    );
  if (query.error)
    return (
      <p className="ks-error-text" role="alert">
        {query.error.message}
      </p>
    );
  const status = (v: string) =>
    ({
      succeeded: t("Confirmed", "Imethibitishwa"),
      submitting: t("Processing", "Inashughulikiwa"),
      uncertain: t("Check provider", "Kagua mtoa huduma"),
      declined: t("Not accepted", "Haijakubaliwa"),
    })[v] || v;
  return (
    <div className="ks-channel-payments">
      {!query.data?.ready ? (
        <div className="ks-sync-empty">
          <Icon name="wallet" />
          <h3>
            {t(
              "Connect your merchant account",
              "Unganisha akaunti yako ya biashara",
            )}
          </h3>
          <p>
            {t(
              "Charges and refunds are implemented through Channex Payments. Activation requires the hotel’s approved payment provider and server configuration. No money is collected until that connection is enabled.",
              "Malipo na marejesho yameunganishwa kupitia Channex Payments. Kuwasha kunahitaji mtoa huduma aliyeidhinishwa wa hoteli na mipangilio ya seva. Hakuna fedha zinazokusanywa mpaka muunganisho uwashwe.",
            )}
          </p>
          <p>
            {t(
              "OTA-collected bookings remain separate from confirmed hotel payments.",
              "Nafasi zilizolipwa kupitia OTA hutofautishwa na malipo yaliyothibitishwa ya hoteli.",
            )}
          </p>
        </div>
      ) : (
        <form
          className="ks-form ks-channel-payment-form"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <h3>
            {t("Process a channel payment", "Shughulikia malipo ya njia")}
          </h3>
          <label>
            {t("Action", "Kitendo")}
            <select
              value={action}
              onChange={(e) => {
                setAction(e.target.value as "charge" | "refund");
                setTarget("");
                changed();
              }}
            >
              <option value="charge">
                {t("Charge booking card", "Toza kadi ya nafasi")}
              </option>
              <option value="refund">
                {t(
                  "Refund confirmed payment",
                  "Rudisha malipo yaliyothibitishwa",
                )}
              </option>
            </select>
          </label>
          <label>
            {action === "charge"
              ? t("Booking", "Nafasi")
              : t("Original payment", "Malipo ya awali")}
            <select
              required
              value={target}
              onChange={(e) => {
                setTarget(e.target.value);
                changed();
              }}
            >
              <option value="">{t("Choose one", "Chagua moja")}</option>
              {action === "charge"
                ? bookings
                    .filter(
                      (b) =>
                        b.state === "imported" &&
                        b.payload.payment_collect !== "ota",
                    )
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.payload.customer.name} · {b.reference} ·{" "}
                        {b.payload.currency}
                      </option>
                    ))
                : query.data.operations
                    .filter(
                      (o) => o.kind === "charge" && o.status === "succeeded",
                    )
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.currency} {o.amount} · {o.reason}
                      </option>
                    ))}
            </select>
          </label>
          <label>
            {t("Amount", "Kiasi")} {currency}
            <input
              required
              inputMode="decimal"
              pattern="[0-9]+([.][0-9]{1,2})?"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                changed();
              }}
            />
          </label>
          {action === "charge" && currency && currency !== "TZS" ? (
            <label>
              {t(
                "Approved TZS per currency unit",
                "TZS zilizoidhinishwa kwa kitengo cha sarafu",
              )}
              <input
                required
                inputMode="decimal"
                value={rate}
                onChange={(e) => {
                  setRate(e.target.value);
                  changed();
                }}
              />
            </label>
          ) : null}
          <label>
            {t("Reason / description", "Sababu / maelezo")}
            <input
              required
              minLength={3}
              maxLength={300}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                changed();
              }}
            />
          </label>
          <p>
            {t(
              "This action submits a real request to the connected provider. Card details stay with Channex.",
              "Kitendo hiki hutuma ombi halisi kwa mtoa huduma aliyeunganishwa. Taarifa za kadi hubaki Channex.",
            )}
          </p>
          {mutation.error ? (
            <p role="alert" className="ks-error-text">
              {mutation.error.message}
            </p>
          ) : null}
          {result ? (
            <p role="status">
              {status(result)}
              {result === "uncertain"
                ? t(
                    " — check the merchant dashboard before trying another payment.",
                    " — kagua dashibodi ya biashara kabla ya malipo mengine.",
                  )
                : ""}
            </p>
          ) : null}
          <button
            className="ks-button"
            disabled={mutation.isPending || !target || !value}
          >
            {mutation.isPending
              ? t("Processing…", "Inashughulikiwa…")
              : action === "charge"
                ? t("Charge payment", "Toza malipo")
                : t("Issue refund", "Rudisha malipo")}
          </button>
        </form>
      )}
      <div className="ks-sync-toolbar">
        <h3>{t("Payment activity", "Matukio ya malipo")}</h3>
      </div>
      {!query.data?.operations.length ? (
        <p className="ks-channel-note">
          {t(
            "No provider payments yet. Confirmed charges and refunds will appear here and in the reservation ledger.",
            "Bado hakuna malipo ya mtoa huduma. Malipo na marejesho yaliyothibitishwa yataonekana hapa na kwenye leja ya nafasi.",
          )}
        </p>
      ) : (
        query.data.operations.map((o) => (
          <details className="ks-sync-job" key={o.id}>
            <summary>
              <div>
                <strong>
                  {o.kind === "charge"
                    ? t("Payment", "Malipo")
                    : t("Refund", "Marejesho")}{" "}
                  · {o.currency} {o.amount}
                </strong>
                <small>{o.reason}</small>
              </div>
              <span className="ks-sync-result">{status(o.status)}</span>
            </summary>
            <div className="ks-sync-job-detail">
              <p>
                {new Date(o.created_at).toLocaleString(
                  locale === "sw" ? "sw-TZ" : "en-GB",
                )}
              </p>
              {o.provider_payment_id ? (
                <p>
                  {t("Provider receipt", "Risiti ya mtoa huduma")}:{" "}
                  <code>{o.provider_payment_id}</code>
                </p>
              ) : null}
              {o.status === "uncertain" ? (
                <p>
                  {t(
                    "Do not repeat this charge or refund until its result is reconciled with the merchant account.",
                    "Usirudie malipo au marejesho haya mpaka matokeo yahakikiwe kwenye akaunti ya biashara.",
                  )}
                </p>
              ) : null}
            </div>
          </details>
        ))
      )}
    </div>
  );
}
