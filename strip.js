const strip = document.querySelector(".strip"), button = strip.querySelector("button");
button.hidden = false;
button.addEventListener("click", () => {
  button.textContent = strip.classList.toggle("paused") ? "Play" : "Pause";
});
