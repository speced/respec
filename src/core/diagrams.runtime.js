// @ts-check
// Also runs in saved pages, where ReSpec is absent. Declare nothing at the top
// level: the build wraps this file in a function, and source mode does not.
document.addEventListener("pointerdown", event => {
  if (!(event.target instanceof Element)) return;
  const pressed = event.target.closest(".diagram-container");
  document.querySelectorAll(".diagram-container--active").forEach(card => {
    if (card !== pressed) card.classList.remove("diagram-container--active");
  });
  if (pressed && event.pointerType !== "mouse") {
    pressed.classList.add("diagram-container--active");
  }
});

document.querySelectorAll(".diagram-flip-btn").forEach(button => {
  button.addEventListener("click", () => {
    const container = button.closest(".diagram-container");
    if (!container) return;
    const isFlipped = container.classList.toggle("diagram-container--flipped");
    button.setAttribute("aria-expanded", String(isFlipped));
    const front = /** @type {HTMLElement | null} */ (
      container.querySelector(".diagram-face--front")
    );
    const back = /** @type {HTMLElement | null} */ (
      container.querySelector(".diagram-face--back")
    );
    const flip = /** @type {HTMLElement | null} */ (
      container.querySelector(".diagram-flip")
    );
    if (front) front.inert = isFlipped;
    if (back) back.inert = !isFlipped;
    // A normal card's back face is absolute, so only this grows the card to a
    // taller source.
    if (flip && back) {
      flip.style.minHeight = isFlipped ? `${back.scrollHeight}px` : "";
    }
  });
});
