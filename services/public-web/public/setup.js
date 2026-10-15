const form = document.querySelector("#setup-form");
if (form) {
  const sw = document.body.dataset.locale === "sw";
  const t = (en, ki) => (sw ? ki : en);
  const steps = [...form.querySelectorAll("[data-step]")];
  const back = document.querySelector("#setup-back");
  const next = document.querySelector("#setup-next");
  const submit = document.querySelector("#setup-submit");
  const status = document.querySelector("#setup-status");
  let step = 0,
    pending = false,
    request;
  form.elements.plan.value = form.dataset.plan;
  function validate() {
    const rooms = Number(form.elements.room_count.value),
      properties = Number(form.elements.property_count.value);
    form.elements.property_count.setCustomValidity(
      properties > rooms
        ? t(
            "Properties cannot exceed total rooms.",
            "Hoteli haziwezi kuzidi jumla ya vyumba.",
          )
        : "",
    );
    const plan = form.elements.plan.value;
    form.elements.plan.setCustomValidity(
      plan &&
        plan !== "collection" &&
        (properties > 1 || rooms > (plan === "essential" ? 15 : 50))
        ? t(
            "Choose a plan that covers your room and property count.",
            "Chagua mpango unaofaa idadi ya vyumba na hoteli.",
          )
        : "",
    );
    for (const input of steps[step].querySelectorAll("input,select"))
      if (!input.reportValidity()) return false;
    return true;
  }
  function render(focus = true) {
    steps.forEach((field, index) => (field.hidden = index !== step));
    back.hidden = step === 0;
    next.hidden = step === 2;
    submit.hidden = step !== 2;
    document.querySelector("#step-label").textContent = t(
      `STEP ${step + 1} OF 3`,
      `HATUA ${step + 1} KATI YA 3`,
    );
    status.textContent = "";
    if (step === 2) {
      const review = document.querySelector("#setup-review");
      review.replaceChildren();
      const values = [
        [t("Hotel", "Hoteli"), form.elements.hotel_name.value],
        [t("Location", "Mahali"), form.elements.location.value],
        [
          t("Size", "Ukubwa"),
          t(
            `${form.elements.room_count.value} rooms · ${form.elements.property_count.value} properties`,
            `${form.elements.room_count.value} vyumba · ${form.elements.property_count.value} hoteli`,
          ),
        ],
        [t("Plan", "Mpango"), form.elements.plan.selectedOptions[0].text],
        [t("Contact", "Mawasiliano"), form.elements.contact_name.value],
        [t("Email", "Barua pepe"), form.elements.email.value],
      ];
      for (const [label, value] of values) {
        const dt = document.createElement("dt"),
          dd = document.createElement("dd");
        dt.textContent = label;
        dd.textContent = value;
        review.append(dt, dd);
      }
    }
    if (focus) {
      const legend = steps[step].querySelector("legend");
      legend.tabIndex = -1;
      legend.focus();
    }
  }
  for (const field of ["room_count", "property_count"])
    form.elements[field].addEventListener("input", () => {
      const rooms = Number(form.elements.room_count.value),
        properties = Number(form.elements.property_count.value);
      form.elements.plan.value =
        properties > 1 || rooms > 50
          ? "collection"
          : rooms > 15
            ? "growth"
            : rooms > 0
              ? "essential"
              : "";
    });
  next.addEventListener("click", () => {
    if (!pending && validate()) {
      step++;
      render();
    }
  });
  back.addEventListener("click", () => {
    if (!pending) {
      step--;
      render();
    }
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending) return;
    if (step < 2) {
      next.click();
      return;
    }
    if (!validate()) return;
    const data = Object.fromEntries(new FormData(form));
    data.room_count = Number(data.room_count);
    data.property_count = Number(data.property_count);
    data.contact_consent = form.elements.contact_consent.checked;
    data.locale = document.body.dataset.locale;
    const fingerprint = JSON.stringify(data);
    if (!request || request.fingerprint !== fingerprint)
      request = { fingerprint, key: crypto.randomUUID() };
    pending = true;
    for (const control of form.querySelectorAll("input,select,button"))
      control.disabled = true;
    form.setAttribute("aria-busy", "true");
    status.textContent = t("Saving your request…", "Tunahifadhi ombi lako…");
    try {
      const response = await fetch("/api/setup-requests", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": request.key,
        },
        body: fingerprint,
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok) {
        const error = new Error(result.error || "request_failed");
        error.status = response.status;
        throw error;
      }
      if (!result.request?.id) throw new Error("invalid_response");
      form.hidden = true;
      document.querySelector("#step-label").hidden = true;
      const success = document.querySelector("#setup-success");
      success.hidden = false;
      document.querySelector("#setup-reference").textContent =
        t("Reference: ", "Namba: ") + result.request.id;
      success.focus();
    } catch (error) {
      status.textContent =
        error.status === 429
          ? t(
              "Too many requests. Please try again in an hour.",
              "Maombi ni mengi. Jaribu tena baada ya saa moja.",
            )
          : t(
              "We could not confirm your request. Your details are still here; please retry.",
              "Hatukuweza kuthibitisha ombi lako. Taarifa zako bado zipo; jaribu tena.",
            );
    } finally {
      pending = false;
      form.removeAttribute("aria-busy");
      for (const control of form.querySelectorAll("input,select,button"))
        control.disabled = false;
    }
  });
  render(false);
}
