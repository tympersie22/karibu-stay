const tabs = [...document.querySelectorAll('[role="tab"]')];
const loader = document.querySelector(".site-loader");
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    loader?.classList.add("site-loader-done");
    loader?.addEventListener("transitionend", () => loader.remove(), {
      once: true,
    });
    window.setTimeout(() => loader?.remove(), 650);
  }),
);
document.querySelectorAll("[data-brand-home]").forEach((brand) => {
  brand.addEventListener("click", (event) => {
    const target = new URL(brand.href, window.location.href);
    if (target.pathname === window.location.pathname) {
      event.preventDefault();
      window.location.reload();
    }
  });
});
function activate(key, focus = false) {
  for (const tab of tabs) {
    const selected = tab.dataset.tab === key;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden =
      !selected;
    if (selected && focus) tab.focus();
  }
}
for (const [index, tab] of tabs.entries()) {
  tab.addEventListener("click", () => activate(tab.dataset.tab));
  tab.addEventListener("keydown", (event) => {
    let next;
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (index + tabs.length - 1) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      activate(tabs[next].dataset.tab, true);
    }
  });
}
document
  .querySelectorAll("[data-open-tab]")
  .forEach((link) =>
    link.addEventListener("click", () => activate(link.dataset.openTab, true)),
  );
if (
  "IntersectionObserver" in window &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches
) {
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }),
    { threshold: 0.08 },
  );
  document.querySelectorAll(".reveal").forEach((node) => {
    node.classList.add("will-reveal");
    observer.observe(node);
  });
}
