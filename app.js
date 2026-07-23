// Verification Log
console.log("CanSat GCS Dashboard Loaded.");

// Clock updater
function updateClock() {
  const now = new Date();
  document.getElementById('clock-display').innerText = now.toUTCString().split(' ')[4] + " UTC";
}
setInterval(updateClock, 1000);
updateClock();
