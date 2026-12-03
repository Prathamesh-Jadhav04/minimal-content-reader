const speech = window.speechSynthesis;
let narration = null;
export function stopNarration() {
  if (!narration) return;
  const {button} = narration;
  narration = null;
  button.textContent = 'Listen';
  speech.cancel();
}
export function listen(article, button, showFeedback) {
  if (narration?.button === button) {
    if (narration.paused) speech.resume();
    else speech.pause();
    narration.paused = !narration.paused;
    button.textContent = narration.paused ? 'Resume' : 'Pause';
    return;
  }
  stopNarration();
  const parts = [...article.querySelectorAll('h1,.prose h2,.prose p')].flatMap(node =>
    node.textContent.trim().match(/[^.!?]+[.!?]+|[^.!?]+$/g) || []);
  const session = {button, paused:false, index:0};
  narration = session;
  function speakNext() {
    if (narration !== session) return;
    if (session.index >= parts.length) { stopNarration(); return; }
    const utterance = new SpeechSynthesisUtterance(parts[session.index++]);
    session.utterance = utterance;
    utterance.lang = document.documentElement.lang || 'en';
    utterance.onend = speakNext;
    utterance.onerror = () => {
      if (narration !== session) return;
      stopNarration();
      showFeedback('Read aloud is unavailable on this device.');
    };
    speech.speak(utterance);
  }
  button.textContent = 'Pause';
  speakNext();
}

export const canNarrate = Boolean(speech && window.SpeechSynthesisUtterance);
