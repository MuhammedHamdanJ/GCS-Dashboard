// ==========================================
// 1. STATE MANAGEMENT
// ==========================================
let isStreaming = false;
let streamInterval = null;
let packetCount = 0;

// Simulation states
let isSeparated = false;
let isParachuteDeployed = false;
let gpsAvailable = true;

// Telemetry state variables
let altitude = 1000.0;
let pressure = 1013.25;
let temperature = 25.0;
let battery = 8.4;
let lat = 12.9716;
let lng = 77.5946;

// Data log array for CSV export
let telemetryLog = [];

// Global visual references
let telemetryChart = null;
let pressureChart = null;
let map = null;
let mapMarker = null;
let flightPath = null;
let flightCoordinates = [];
let scene = null, camera = null, renderer = null, canSatModel = null;

// ==========================================
// 2. INITIALIZE COMPONENTS ON PAGE LOAD
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
  initChart();
  initPressureChart();
  initMap();
  init3D();
  initCamera();
});

// --- 2A. Chart.js Setup (Altitude) ---
function initChart() {
  const ctx = document.getElementById('telemetryChart').getContext('2d');
  telemetryChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Altitude (m)',
        data: [],
        borderColor: '#3182ce',
        backgroundColor: 'rgba(49, 130, 206, 0.2)',
        borderWidth: 2,
        tension: 0.3,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: '#a0aec0' }, grid: { color: '#2d3748' } },
        y: { ticks: { color: '#a0aec0' }, grid: { color: '#2d3748' } }
      },
      plugins: {
        legend: { labels: { color: '#e1e6ed' } }
      }
    }
  });
}

// --- 2A-2. Chart.js Setup (Pressure) ---
function initPressureChart() {
  const ctx = document.getElementById('pressureChart').getContext('2d');
  pressureChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Pressure (hPa)',
        data: [],
        borderColor: '#dd6b20',
        backgroundColor: 'rgba(221, 107, 32, 0.2)',
        borderWidth: 2,
        tension: 0.3,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: '#a0aec0' }, grid: { color: '#2d3748' } },
        y: { ticks: { color: '#a0aec0' }, grid: { color: '#2d3748' } }
      },
      plugins: {
        legend: { labels: { color: '#e1e6ed' } }
      }
    }
  });
}

// --- 2B. Leaflet Map Setup (Resize Observer Fixed) ---
function initMap() {
  const mapElement = document.getElementById('map');
  if (!mapElement || typeof L === 'undefined') {
    console.error("Map container or Leaflet library missing.");
    return;
  }

  // Clear existing instance if re-initializing
  if (map !== null) {
    map.remove();
  }

  // Initialize Leaflet Map
  map = L.map('map').setView([lat, lng], 15);

  // CARTO Dark Matter Tiles
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    subdomains: 'abcd',
    attribution: '© OpenStreetMap © CARTO'
  }).addTo(map);

  // Red circle marker for payload position
  mapMarker = L.circleMarker([lat, lng], {
    color: '#e53e3e',
    fillColor: '#fc8181',
    fillOpacity: 0.9,
    radius: 8
  }).addTo(map).bindPopup("CanSat Payload");

  // Flight path line
  flightPath = L.polyline([], { color: '#3182ce', weight: 3 }).addTo(map);

  const resizeObserver = new ResizeObserver(() => {
    if (map) {
      map.invalidateSize();
    }
  });

  // Watch the #map div for ANY height/width change caused by CSS
  resizeObserver.observe(mapElement);
}

// --- 2C. Three.js 3D Orientation Model Setup ---
function init3D() {
  const container = document.getElementById('3d-container');
  if (!container) return;

  const width = container.clientWidth || 300;
  const height = container.clientHeight || 180;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a202c);

  camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
  camera.position.set(0, 0, 4.5);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(window.devicePixelRatio);
  
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  // Bright lighting so the drone textures show up clearly
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.8);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
  dirLight.position.set(5, 10, 7);
  scene.add(dirLight);

  // --- LOAD EXTERNAL 3D DRONE MODEL FILE HERE ---
  const LoaderClass = window.GLTFLoader || THREE.GLTFLoader;
  const loader = new LoaderClass();
  
  loader.load('models/3d-drone.glb', (gltf) => {
    canSatModel = gltf.scene;
    console.log("3D Drone model loaded successfully:", canSatModel);

    // Recenter the model geometry
    const box = new THREE.Box3().setFromObject(canSatModel);
    const center = box.getCenter(new THREE.Vector3());
    canSatModel.position.sub(center);

    // Auto-adjust camera distance based on drone dimensions
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0) {
      camera.position.z = maxDim * 2.0;
    }

    scene.add(canSatModel);
  }, 
  (xhr) => {
    console.log(`Loading model: ${(xhr.loaded / xhr.total * 100).toFixed(2)}% loaded`);
  }, 
  (error) => {
    console.error('CRITICAL: Error loading 3D drone model!', error);
  });

  function animate() {
    requestAnimationFrame(animate);

    if (canSatModel) {
      canSatModel.rotation.y += 0.005;
    }

    renderer.render(scene, camera);
  }
  animate();

  window.addEventListener('resize', () => {
    if (!container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
}

// --- 2D. Payload Camera Integration ---
function initCamera() {
  const videoElement = document.getElementById('webcam-feed');
  const btnStartCam = document.getElementById('btn-cam-start');
  const btnStopCam = document.getElementById('btn-cam-stop');
  let mediaStream = null;

  btnStartCam.addEventListener('click', async () => {
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      videoElement.srcObject = mediaStream;
    } catch (err) {
      alert("Unable to access camera: " + err.message);
    }
  });

  btnStopCam.addEventListener('click', () => {
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      videoElement.srcObject = null;
    }
  });
}

// ==========================================
// 3. MOCK DATA GENERATOR
// ==========================================
function generateMockTelemetry() {
  packetCount++;

  let descentRate = Number((Math.random() * 2 + 8).toFixed(1));
  altitude = Math.max(0, Number((altitude - descentRate).toFixed(1)));
  
  pressure = Number((1013.25 - altitude * 0.12).toFixed(2));
  temperature = Number((25.0 - altitude * 0.0065 + (Math.random() * 0.4 - 0.2)).toFixed(1));
  battery = Number(Math.max(6.0, battery - 0.001).toFixed(2));
  
  lat += (Math.random() - 0.5) * 0.0002;
  lng += (Math.random() - 0.5) * 0.0002;

  let roll = Math.floor((Math.random() - 0.5) * 40);
  let pitch = Math.floor((Math.random() - 0.5) * 40);
  let yaw = Math.floor(Math.random() * 360);

  const packet = {
    timestamp: new Date().toISOString(),
    packetCount,
    altitude,
    pressure,
    temperature,
    descentRate,
    battery,
    lat: Number(lat.toFixed(4)),
    lng: Number(lng.toFixed(4)),
    roll,
    pitch,
    yaw,
    faultDescent: (descentRate < 8.0 || descentRate > 10.0) ? 1 : 0,
    faultGps: gpsAvailable ? 0 : 1,
    faultSeparation: isSeparated ? 0 : 1,
    faultParachute: isParachuteDeployed ? 1 : 0
  };

  telemetryLog.push(packet);
  return packet;
}

// ==========================================
// 4. REAL-TIME UI UPDATES
// ==========================================
function updateDashboard(data) {
  // Readout displays
  document.getElementById('val-packet').innerText = data.packetCount;
  document.getElementById('val-alt').innerText = data.altitude;
  document.getElementById('val-press').innerText = data.pressure;
  document.getElementById('val-batt').innerText = data.battery;
  document.getElementById('val-temp').innerText = data.temperature;
  document.getElementById('val-descent').innerText = data.descentRate;
  document.getElementById('val-lat').innerText = data.lat;
  document.getElementById('val-lng').innerText = data.lng;

  document.getElementById('val-roll').innerText = `${data.roll}°`;
  document.getElementById('val-pitch').innerText = `${data.pitch}°`;
  document.getElementById('val-yaw').innerText = `${data.yaw}°`;

  // Fault system
  updateErrorCodeSystem(data);

  // Line Charts
  const timeLabel = new Date().toLocaleTimeString();
  
  // Altitude Chart Update
  telemetryChart.data.labels.push(timeLabel);
  telemetryChart.data.datasets[0].data.push(data.altitude);

  if (telemetryChart.data.labels.length > 20) {
    telemetryChart.data.labels.shift();
    telemetryChart.data.datasets[0].data.shift();
  }
  telemetryChart.update();

  // Pressure Chart Update
  pressureChart.data.labels.push(timeLabel);
  pressureChart.data.datasets[0].data.push(data.pressure);

  if (pressureChart.data.labels.length > 20) {
    pressureChart.data.labels.shift();
    pressureChart.data.datasets[0].data.shift();
  }
  pressureChart.update();

  // GPS Map
  const newPos = [data.lat, data.lng];
  mapMarker.setLatLng(newPos);
  flightCoordinates.push(newPos);
  flightPath.setLatLngs(flightCoordinates);
  map.panTo(newPos);

  // 3D Model Rotation
  if (canSatModel) {
    canSatModel.rotation.x = data.pitch * (Math.PI / 180);
    canSatModel.rotation.z = data.roll * (Math.PI / 180);
    canSatModel.rotation.y = data.yaw * (Math.PI / 180);
  }
}

function updateErrorCodeSystem(data) {
  updateDigitBox('digit-1', data.faultDescent);
  updateDigitBox('digit-2', data.faultGps);
  updateDigitBox('digit-3', data.faultSeparation);
  updateDigitBox('digit-4', data.faultParachute);

  const fullCode = `${data.faultDescent}${data.faultGps}${data.faultSeparation}${data.faultParachute}`;
  const statusLabel = fullCode === "0000" ? "0000 (NORMAL)" : `${fullCode} (FAULT DETECTED)`;
  document.getElementById('full-error-code').innerText = statusLabel;
}

function updateDigitBox(elementId, status) {
  const box = document.getElementById(elementId);
  box.querySelector('.digit').innerText = status;
  if (status === 1) {
    box.classList.add('fault');
  } else {
    box.classList.remove('fault');
  }
}

// ==========================================
// 5. CONTROLS & EVENT LISTENERS
// ==========================================
function startTelemetryStream() {
  if (isStreaming) return;
  isStreaming = true;
  document.getElementById('mission-status').innerText = "STATUS: STREAMING";
  document.getElementById('mission-status').style.backgroundColor = "#38a169";

  streamInterval = setInterval(() => {
    const data = generateMockTelemetry();
    updateDashboard(data);
  }, 1000);
}

function stopTelemetryStream() {
  isStreaming = false;
  clearInterval(streamInterval);
  document.getElementById('mission-status').innerText = "STATUS: PAUSED";
  document.getElementById('mission-status').style.backgroundColor = "#e53e3e";
}

document.getElementById('btn-start').addEventListener('click', startTelemetryStream);
document.getElementById('btn-stop').addEventListener('click', stopTelemetryStream);

document.getElementById('btn-reset').addEventListener('click', () => {
  packetCount = 0;
  altitude = 1000.0;
  isSeparated = false;
  isParachuteDeployed = false;
  gpsAvailable = true;
  flightCoordinates = [];
  telemetryLog = [];
  if (flightPath) flightPath.setLatLngs([]);
  
  if (telemetryChart) {
    telemetryChart.data.labels = [];
    telemetryChart.data.datasets[0].data = [];
    telemetryChart.update();
  }

  if (pressureChart) {
    pressureChart.data.labels = [];
    pressureChart.data.datasets[0].data = [];
    pressureChart.update();
  }

  document.getElementById('val-packet').innerText = 0;
  document.getElementById('val-alt').innerText = "1000.0";
  document.getElementById('cmd-log').innerText = "Awaiting command...";
});

document.getElementById('btn-sync-time').addEventListener('click', () => {
  const now = new Date();
  document.getElementById('clock-display').innerText = now.toUTCString().split(' ')[4] + " UTC";
  alert("GCS clock synced with PC time!");
});

// CSV Export (Blob API)
document.getElementById('btn-export-csv').addEventListener('click', () => {
  if (telemetryLog.length === 0) {
    alert("No telemetry data captured yet.");
    return;
  }

  const headers = Object.keys(telemetryLog[0]).join(",");
  const rows = telemetryLog.map(entry => Object.values(entry).join(","));
  const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].join("\n");

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `cansat_telemetry_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
});

// Export Charts as Images (PNG)
document.getElementById('btn-export-charts').addEventListener('click', () => {
  const downloadChart = (chartInstance, fileName) => {
    if (!chartInstance) return;
    const imageURI = chartInstance.toBase64Image();
    const link = document.createElement('a');
    link.href = imageURI;
    link.download = `${fileName}_${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  downloadChart(telemetryChart, 'altitude_chart');
  setTimeout(() => downloadChart(pressureChart, 'pressure_chart'), 200);
});

// Mission Commands
document.getElementById('btn-separate').addEventListener('click', () => {
  isSeparated = true;
  document.getElementById('cmd-log').innerText = "COMMAND SENT: Manual Separation";
});
document.getElementById('btn-parachute').addEventListener('click', () => {
  isParachuteDeployed = true;
  document.getElementById('cmd-log').innerText = "COMMAND SENT: Emergency Parachute Deployed!";
});
document.getElementById('btn-redundant').addEventListener('click', () => {
  document.getElementById('cmd-log').innerText = "COMMAND SENT: Redundant Activation";
});
