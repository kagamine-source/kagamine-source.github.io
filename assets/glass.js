const motion = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");

for (const card of document.querySelectorAll(".glass-card")) {
  card.addEventListener("pointermove", (event) => {
    if (!motion.matches || event.pointerType !== "mouse") return;

    const bounds = card.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;

    card.style.setProperty("--light-x", `${x * 100}%`);
    card.style.setProperty("--light-y", `${y * 100}%`);
    card.style.setProperty("--drift-x", `${(x - 0.5) * 24}px`);
    card.style.setProperty("--drift-y", `${(y - 0.5) * 18}px`);
  });

  card.addEventListener("pointerleave", () => {
    for (const property of ["--light-x", "--light-y", "--drift-x", "--drift-y"]) {
      card.style.removeProperty(property);
    }
  });
}
