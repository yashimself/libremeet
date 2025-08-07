// LibreMeet Popup Controller
class LibreMeetPopup {
  constructor() {
    this.currentState = "welcome";
    this.recordingTimer = null;
    this.recordingStartTime = null;
    this.currentResults = null;

    this.init();
  }

  init() {
    // Initialize UI elements
    this.initializeElements();

    // Add event listeners
    this.addEventListeners();

    // Check initial state
    this.checkRecordingStatus();

    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
    });
  }

  initializeElements() {
    // State containers
    this.welcomeState = document.getElementById("welcome-state");
    this.recordingState = document.getElementById("recording-state");
    this.processingState = document.getElementById("processing-state");
    this.resultsState = document.getElementById("results-state");
    this.errorState = document.getElementById("error-state");

    // Recording elements
    this.recordingTimer = document.getElementById("recording-timer");
    this.stopRecordingBtn = document.getElementById("stop-recording-btn");

    // Results elements
    this.transcriptContent = document.getElementById("transcript-content");
    this.meetingDuration = document.getElementById("meeting-duration");
    this.wordCount = document.getElementById("word-count");
    this.processedTime = document.getElementById("processed-time");

    // Action buttons
    this.downloadBtn = document.getElementById("download-btn");
    this.newRecordingBtn = document.getElementById("new-recording-btn");
    this.showFullTranscriptBtn = document.getElementById(
      "show-full-transcript-btn"
    );
    this.retryBtn = document.getElementById("retry-btn");

    // Modal elements
    this.transcriptModal = document.getElementById("transcript-modal");
    this.fullTranscriptContent = document.getElementById(
      "full-transcript-content"
    );
    this.closeModalBtn = document.getElementById("close-modal-btn");

    // Status indicator
    this.statusIndicator = document.getElementById("status-indicator");
    this.statusText = document.querySelector(".status-text");
    this.statusDot = document.querySelector(".status-dot");
  }

  addEventListeners() {
    // Recording controls
    this.stopRecordingBtn?.addEventListener("click", () => {
      this.stopRecording();
    });

    // Results actions
    this.downloadBtn?.addEventListener("click", () => {
      this.downloadResults();
    });

    this.newRecordingBtn?.addEventListener("click", () => {
      this.resetToWelcome();
    });

    this.showFullTranscriptBtn?.addEventListener("click", () => {
      this.showFullTranscript();
    });

    // Error handling
    this.retryBtn?.addEventListener("click", () => {
      this.retryProcessing();
    });

    // Modal controls
    this.closeModalBtn?.addEventListener("click", () => {
      this.hideModal();
    });

    // Close modal when clicking outside
    this.transcriptModal?.addEventListener("click", (e) => {
      if (e.target === this.transcriptModal) {
        this.hideModal();
      }
    });
  }

  async checkRecordingStatus() {
    try {
      const response = await chrome.runtime.sendMessage({
        action: "GET_RECORDING_STATUS",
      });

      if (response.success) {
        if (response.data.isRecording) {
          this.showRecordingState(response.data.duration);
        } else {
          this.showWelcomeState();
        }
      } else {
        this.showWelcomeState();
      }
    } catch (error) {
      this.showWelcomeState();
    }
  }

  handleMessage(message, sender, sendResponse) {
    switch (message.action) {
      case "SHOW_RESULTS":
        this.showResults(message.data);
        break;

      case "RECORDING_STARTED":
        this.showRecordingState();
        break;

      case "RECORDING_STOPPED":
        this.showProcessingState();
        break;

      case "PROCESSING_COMPLETE":
        this.showResults(message.data);
        break;

      case "ERROR":
        this.showError(message.error);
        break;
    }
  }

  showWelcomeState() {
    this.currentState = "welcome";
    this.hideAllStates();
    this.welcomeState.classList.remove("hidden");
    this.updateStatus("Ready", "ready");
  }

  showRecordingState(duration = 0) {
    this.currentState = "recording";
    this.hideAllStates();
    this.recordingState.classList.remove("hidden");
    this.updateStatus("Recording", "recording");

    // Start timer
    this.startRecordingTimer(duration);
  }

  showProcessingState() {
    this.currentState = "processing";
    this.hideAllStates();
    this.processingState.classList.remove("hidden");
    this.updateStatus("Processing", "processing");

    // Stop timer
    this.stopRecordingTimer();
  }

  showResults(data) {
    this.currentState = "results";
    this.currentResults = data;
    this.hideAllStates();
    this.resultsState.classList.remove("hidden");
    this.updateStatus("Complete", "complete");

    // Populate results
    this.populateResults(data);
  }

  showError(error) {
    this.currentState = "error";
    this.hideAllStates();
    this.errorState.classList.remove("hidden");
    this.updateStatus("Error", "error");

    // Set error message
    const errorMessage = document.getElementById("error-message");
    if (errorMessage) {
      errorMessage.textContent =
        error || "An error occurred while processing your recording.";
    }
  }

  hideAllStates() {
    this.welcomeState?.classList.add("hidden");
    this.recordingState?.classList.add("hidden");
    this.processingState?.classList.add("hidden");
    this.resultsState?.classList.add("hidden");
    this.errorState?.classList.add("hidden");
  }

  updateStatus(text, type) {
    if (this.statusText) {
      this.statusText.textContent = text;
    }

    if (this.statusDot) {
      this.statusDot.className = `status-dot ${type}`;
    }
  }

  startRecordingTimer(initialDuration = 0) {
    this.recordingStartTime = Date.now() - initialDuration * 1000;

    this.recordingTimer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - this.recordingStartTime) / 1000);
      const minutes = Math.floor(elapsed / 60);
      const seconds = elapsed % 60;

      if (this.recordingTimer) {
        this.recordingTimer.textContent = `${minutes
          .toString()
          .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
      }
    }, 1000);
  }

  stopRecordingTimer() {
    if (this.recordingTimer) {
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }
  }

  async stopRecording() {
    try {
      // Check if we're currently recording before attempting to stop
      const statusResponse = await chrome.runtime.sendMessage({
        action: "GET_RECORDING_STATUS",
      });

      if (!statusResponse.isRecording) {
        return;
      }

      const response = await chrome.runtime.sendMessage({
        action: "STOP_RECORDING",
      });

      if (response.success) {
        this.showProcessingState();
      } else {
        this.showError(response.error || "Failed to stop recording");
      }
    } catch (error) {
      this.showError("Failed to stop recording");
    }
  }

  populateResults(data) {
    // Populate transcript (show first 200 characters)
    if (this.transcriptContent && data.transcript) {
      const shortTranscript =
        data.transcript.length > 200
          ? data.transcript.substring(0, 200) + "..."
          : data.transcript;
      this.transcriptContent.innerHTML = `<p>${shortTranscript}</p>`;
    }

    // Populate meeting details
    if (this.meetingDuration && data.duration) {
      const minutes = Math.floor(data.duration / 60);
      const seconds = data.duration % 60;
      this.meetingDuration.textContent = `${minutes}:${seconds
        .toString()
        .padStart(2, "0")}`;
    }

    if (this.wordCount && data.transcript) {
      const words = data.transcript.split(" ").length;
      this.wordCount.textContent = words.toLocaleString();
    }

    if (this.processedTime && data.processing_time) {
      this.processedTime.textContent = `${data.processing_time}s`;
    }
  }

  downloadResults() {
    if (!this.currentResults) return;

    const content = `LibreMeet Meeting Transcript
Generated on: ${new Date().toLocaleString()}

TRANSCRIPT:
${this.currentResults.transcript || "No transcript available"}

MEETING DETAILS:
- Duration: ${this.meetingDuration?.textContent || "--"}
- Words: ${this.wordCount?.textContent || "--"}
- Processing Time: ${this.processedTime?.textContent || "--"}
`;

    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = `libremeet-meeting-${
      new Date().toISOString().split("T")[0]
    }.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  showFullTranscript() {
    if (!this.currentResults?.transcript) return;

    this.fullTranscriptContent.innerHTML = `<p>${this.currentResults.transcript}</p>`;
    this.transcriptModal.classList.remove("hidden");
  }

  hideModal() {
    this.transcriptModal.classList.add("hidden");
  }

  resetToWelcome() {
    this.currentResults = null;
    this.showWelcomeState();
  }

  retryProcessing() {
    this.showWelcomeState();
  }
}

// Initialize popup when DOM is loaded
document.addEventListener("DOMContentLoaded", () => {
  new LibreMeetPopup();
});
