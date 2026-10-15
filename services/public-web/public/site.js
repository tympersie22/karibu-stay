const form = document.querySelector("#booking-form");
if (form) {
  const sw = document.body.dataset.locale === "sw";
  const reference = document.body.dataset.reference === "true";
  const status = document.querySelector("#form-status");
  const offers = document.querySelector("#offers");
  const guestFields = document.querySelector("#guest-fields");
  const button = document.querySelector("#availability-button");
  let currentOffers = [];
  let request = null;
  let availabilityVersion = 0;
  let quotedDates = null;
  const say = (en, kiswahili) => {
    status.textContent = sw ? kiswahili : en;
  };
  const dates = () => ({
    arrival: form.elements.arrival.value,
    departure: form.elements.departure.value,
    adults: Number(form.elements.adults.value),
  });
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Dar_es_Salaam",
  }).format(new Date());
  form.elements.arrival.min = today;
  form.elements.departure.min = today;
  const resetQuote = () => {
    availabilityVersion++;
    quotedDates = null;
    currentOffers = [];
    request = null;
    offers.replaceChildren();
    guestFields.hidden = true;
    button.disabled = false;
    form.querySelector('button[type="submit"]').hidden = false;
    say(
      "Check availability again for your updated stay.",
      "Angalia upatikanaji tena kwa ukaaji uliobadilishwa.",
    );
  };
  for (const field of ["arrival", "departure", "adults"])
    form.elements[field].addEventListener("input", resetQuote);
  button.addEventListener("click", async () => {
    if (
      !form.elements.arrival.value ||
      !form.elements.departure.value ||
      !form.elements.adults.value
    ) {
      say(
        "Choose your dates and party size first.",
        "Chagua tarehe na idadi ya wageni kwanza.",
      );
      return;
    }
    const input = dates();
    const version = ++availabilityVersion;
    quotedDates = null;
    currentOffers = [];
    if (input.departure <= input.arrival) {
      say(
        "Departure must follow arrival.",
        "Kuondoka lazima kufuate kuwasili.",
      );
      return;
    }
    button.disabled = true;
    form.querySelector('button[type="submit"]').hidden = false;
    offers.replaceChildren();
    guestFields.hidden = true;
    say("Checking availability…", "Tunaangalia upatikanaji…");
    try {
      const query = new URLSearchParams({
        arrival: input.arrival,
        departure: input.departure,
      });
      const response = await fetch(`/api/availability?${query}`);
      const result = await response.json();
      if (version !== availabilityVersion) return;
      if (!response.ok) throw new Error(result.error || "availability_failed");
      const grouped = new Map();
      for (const offer of result.offers || []) {
        const key = JSON.stringify([
          offer.room_type,
          offer.rate_plan_id,
          offer.total_tzs,
        ]);
        const group = grouped.get(key);
        if (group) group.available_count++;
        else grouped.set(key, { ...offer, available_count: 1 });
      }
      currentOffers = Array.from(grouped.values());
      if (!currentOffers.length) {
        say(
          "No rooms are available for these dates. Please try another stay.",
          "Hakuna vyumba kwa tarehe hizi. Tafadhali jaribu tarehe nyingine.",
        );
        return;
      }
      const list = document.createElement("div");
      list.className = "offer-list";
      const heading = document.createElement("p");
      heading.textContent = sw ? "Chagua chumba" : "Choose a room";
      list.append(heading);
      currentOffers.forEach((offer, index) => {
        const label = document.createElement("label");
        label.className = "offer";
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "offer";
        radio.value = String(index);
        radio.checked = index === 0;
        const name = document.createElement("strong");
        const plan = offer.rate_plan_name.startsWith(offer.room_type)
          ? offer.rate_plan_name
              .slice(offer.room_type.length)
              .replace(/^[\s·—-]+/, "")
          : offer.rate_plan_name;
        name.textContent = `${offer.room_type} · ${plan} · ${offer.available_count} ${sw ? "vinapatikana" : "available"}`;
        const price = document.createElement("span");
        price.textContent = `TZS ${Number(offer.total_tzs).toLocaleString("en-TZ")}`;
        label.append(radio, name, price);
        list.append(label);
      });
      offers.append(list);
      quotedDates = JSON.stringify(input);
      guestFields.hidden = false;
      say(
        "This is a request. The hotel will confirm before a room is held.",
        "Hili ni ombi. Hoteli itathibitisha kabla ya chumba kuzuiwa.",
      );
    } catch {
      if (version !== availabilityVersion) return;
      say(
        "We could not check availability. Please try again.",
        "Hatukuweza kuangalia upatikanaji. Jaribu tena.",
      );
    } finally {
      if (version === availabilityVersion) button.disabled = false;
    }
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const selected = form.querySelector('input[name="offer"]:checked');
    const offer = currentOffers[Number(selected?.value)];
    if (!offer || quotedDates !== JSON.stringify(dates())) {
      say(
        "Check availability before sending your request.",
        "Angalia upatikanaji kabla ya kutuma ombi.",
      );
      return;
    }
    const body = {
      ...dates(),
      room_id: offer.room_id,
      rate_plan_id: offer.rate_plan_id,
      guest_name: form.elements.guest_name.value.trim(),
      guest_email: form.elements.guest_email.value.trim(),
      guest_locale: document.body.dataset.locale,
      website: form.elements.website.value,
    };
    const fingerprint = JSON.stringify(body);
    if (!request || request.fingerprint !== fingerprint)
      request = { fingerprint, key: crypto.randomUUID() };
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    button.disabled = true;
    for (const field of ["arrival", "departure", "adults"])
      form.elements[field].disabled = true;
    say("Sending your request…", "Tunatuma ombi lako…");
    try {
      const response = await fetch("/api/inquiries", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": request.key,
        },
        body: fingerprint,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "request_failed");
      say(
        reference
          ? "Sample request received. Open Booking requests in the owner dashboard to confirm it. No email is sent."
          : "Request received. The hotel will contact you to confirm; no room is held yet.",
        reference
          ? "Ombi la mfano limepokelewa. Fungua Maombi ya nafasi kwenye dashibodi kuthibitisha. Hakuna barua pepe inayotumwa."
          : "Ombi limepokelewa. Hoteli itawasiliana nawe kuthibitisha; chumba bado hakijazuiwa.",
      );
      submit.hidden = true;
    } catch {
      say(
        "Your request could not be sent. Please try again or email the hotel.",
        "Ombi halikutumwa. Tafadhali jaribu tena au tuma barua pepe kwa hoteli.",
      );
    } finally {
      submit.disabled = false;
      button.disabled = false;
      for (const field of ["arrival", "departure", "adults"])
        form.elements[field].disabled = false;
    }
  });
}
