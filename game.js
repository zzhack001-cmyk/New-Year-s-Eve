document.addEventListener("touchmove", (event) => {
    event.preventDefault();
}, { passive: false });

const enterButton = document.getElementById("enter-room-btn");

const gameContainer = document.getElementById("game-container");
const sharedControls = document.getElementById("shared-controls");

enterButton.addEventListener("click", function() {
  gameContainer.style.display = "none";
  sharedControls.style.display = "block";
});
