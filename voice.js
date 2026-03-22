/*
  Reusable voice command controller built on Web Speech API.
  This module is free to use and requires no paid API.
*/

export class VoiceCommandController {
  constructor(options = {}) {
    this.onStart = options.onStart || (() => {});
    this.onResult = options.onResult || (() => {});
    this.onError = options.onError || (() => {});
    this.onEnd = options.onEnd || (() => {});

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    this.isSupported = Boolean(SpeechRecognition);
    this.isListening = false;
    this.recognition = null;

    if (this.isSupported) {
      this.recognition = new SpeechRecognition();
      this.recognition.lang = "en-US";
      this.recognition.continuous = false;
      this.recognition.interimResults = false;
      this.bindEvents();
    }
  }

  bindEvents() {
    this.recognition.onstart = () => {
      this.isListening = true;
      this.onStart();
    };

    this.recognition.onresult = (event) => {
      const transcript = event?.results?.[0]?.[0]?.transcript?.trim() || "";
      if (!transcript) {
        this.onError("No speech detected. Please try again.");
        return;
      }
      this.onResult(transcript);
    };

    this.recognition.onerror = (event) => {
      let message = "Speech recognition failed. Please try again.";

      if (event?.error === "not-allowed") {
        message = "Microphone permission was denied.";
      } else if (event?.error === "no-speech") {
        message = "No speech detected. Please speak clearly.";
      } else if (event?.error === "audio-capture") {
        message = "No microphone was found.";
      }

      this.onError(message);
    };

    this.recognition.onend = () => {
      this.isListening = false;
      this.onEnd();
    };
  }

  async start() {
    if (!this.isSupported) {
      this.onError("Speech recognition is not supported in this browser.");
      return;
    }

    if (this.isListening) return;

    // getUserMedia must be called first in extension popups so that Chrome
    // actually shows the microphone permission prompt and grants access.
    // Without this, SpeechRecognition always fails with "not-allowed".
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Permission granted — immediately release the stream; SpeechRecognition
      // will open its own internal audio channel.
      stream.getTracks().forEach((t) => t.stop());
    } catch (err) {
      this.onError("Microphone permission was denied.");
      return;
    }

    try {
      this.recognition.start();
    } catch (_error) {
      this.onError("Unable to start listening. Please try again.");
    }
  }

  stop() {
    if (!this.recognition || !this.isListening) return;
    this.recognition.stop();
  }
}
