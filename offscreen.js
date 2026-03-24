const audioPlayer = document.getElementById('audioPlayer');

chrome.runtime.onMessage.addListener((message) => {
  if (message.target !== 'offscreen') return;

  if (message.type === 'play') {
    audioPlayer.src = message.url;
    audioPlayer.play().catch(e => console.error("Erreur lecture:", e));
  } else if (message.type === 'stop') {
    audioPlayer.pause();
    audioPlayer.src = "";
  } else if (message.type === 'volume') {
    audioPlayer.volume = message.value;
  }
});