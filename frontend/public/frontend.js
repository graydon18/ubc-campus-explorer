// frontend/public/frontend.js

document.getElementById("click-me-button").addEventListener("click", handleClickMe);

function handleClickMe() {
	alert("Button Clicked!");
}

document.getElementById("api-key").textContent = import.meta.env.API_KEY;
