let stations = [];
const playlistElement = document.getElementById('playlist');
const volumeSlider = document.getElementById('volumeSlider');
const statusText = document.getElementById('status');
const m3uUrlInput = document.getElementById('m3uUrl');

// --- INITIALISATION ---
document.addEventListener('DOMContentLoaded', () => {
    chrome.storage.local.get(['savedStations', 'lastVolume', 'lastUrl'], (result) => {
        if (result.savedStations && result.savedStations.length > 0) {
            stations = result.savedStations;
            renderPlaylist();
        }
        if (result.lastUrl && m3uUrlInput) m3uUrlInput.value = result.lastUrl;
        if (result.lastVolume !== undefined && volumeSlider) {
            volumeSlider.value = result.lastVolume;
            updateVolume(result.lastVolume);
        }
    });
});

// --- VOLUME ---
if (volumeSlider) {
    volumeSlider.oninput = (e) => {
        const vol = e.target.value;
        updateVolume(vol);
        chrome.storage.local.set({ lastVolume: vol });
    };
}

async function updateVolume(vol) {
    try {
        await setupOffscreen();
        chrome.runtime.sendMessage({ target: 'offscreen', type: 'volume', value: vol });
    } catch (e) { console.log("Offscreen non prêt"); }
}

// --- CORE ---
function parseM3U(data, sourceUrl = null) {
    const lines = data.split('\n');
    let currentName = "";
    stations = [];
    lines.forEach((line) => {
        line = line.replace(/[\r\n]/g, "").trim();
        if (line.startsWith('#EXTINF:')) {
            currentName = line.split(',').pop();
        } else if (line && !line.startsWith('#')) {
            stations.push({
                id: Date.now() + Math.random(),
                name: currentName || line.split('/').pop(),
                url: line.startsWith('http://') ? line.replace('http://', 'https://') : line,
                logo: ""
            });
            currentName = "";
        }
    });
    if (sourceUrl) chrome.storage.local.set({ lastUrl: sourceUrl });
    saveAndRender();
}

function saveAndRender() {
    chrome.storage.local.set({ savedStations: stations });
    renderPlaylist();
}

function renderPlaylist() {
    if (!playlistElement) return;
    playlistElement.innerHTML = "";
    stations.forEach((s, index) => {
        const li = document.createElement('li');
        li.className = 'station';
        const img = document.createElement('img');
        img.src = s.logo || "https://www.gstatic.com/images/icons/material/system/2x/radio_black_24dp.png";
        img.onclick = (e) => { e.stopPropagation(); changeLogo(index); };
        const info = document.createElement('div');
        info.className = 'station-info';
        info.innerHTML = `<span class="station-name">${s.name}</span>`;
        const editBtn = document.createElement('button');
        editBtn.className = 'edit-btn';
        editBtn.textContent = "Nom";
        editBtn.onclick = (e) => { e.stopPropagation(); renameStation(index); };
        li.onclick = async () => {
            document.querySelectorAll('.station').forEach(el => el.classList.remove('active'));
            li.classList.add('active');
            if(statusText) statusText.textContent = "Lecture : " + s.name;
            await setupOffscreen();
            chrome.runtime.sendMessage({ target: 'offscreen', type: 'play', url: s.url });
            updateVolume(volumeSlider.value);
        };
        li.append(img, info, editBtn);
        playlistElement.appendChild(li);
    });
}

function renameStation(index) {
    const name = prompt("Nouveau nom :", stations[index].name);
    if (name) { stations[index].name = name; saveAndRender(); }
}

function changeLogo(index) {
    const url = prompt("URL de l'image :");
    if (url) { stations[index].logo = url; saveAndRender(); }
}

async function setupOffscreen() {
    const existing = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    if (existing.length === 0) {
        await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Radio' });
    }
}

// --- BUTTONS ---
const btnUrl = document.getElementById('loadUrlBtn');
if (btnUrl) {
    btnUrl.onclick = async () => {
        const url = m3uUrlInput.value.trim();
        if (!url) return;
        try {
            const res = await fetch(url);
            const data = await res.text();
            parseM3U(data, url);
        } catch (e) { if(statusText) statusText.textContent = "Erreur réseau"; }
    };
}

const btnFile = document.getElementById('m3uFile');
if (btnFile) {
    btnFile.onchange = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (ev) => parseM3U(ev.target.result);
            reader.readAsText(file);
        }
    };
}

const btnStop = document.getElementById('stopBtn');
if (btnStop) {
    btnStop.onclick = () => {
        chrome.runtime.sendMessage({ target: 'offscreen', type: 'stop' });
        document.querySelectorAll('.station').forEach(el => el.classList.remove('active'));
        if (statusText) statusText.textContent = "Arrêté";
    };
}