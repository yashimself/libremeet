// LibreMeet Content Script
class LibreMeetContentScript {
  constructor() {
    this.isInMeeting = false;
    this.recordingPrompt = null;
    this.isRecording = false; // Track recording state
    this.meetingDetector = null;

    this.init();
  }

  init() {
    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
      return true;
    });

    // Start meeting detection
    this.startMeetingDetection();

    // Check initial state and show prompt if on Google Meet
    if (this.checkMeetingStatus()) {
      // Show recording prompt after a short delay
      setTimeout(() => {
        this.showRecordingPrompt();
      }, 2000);
    }
  }

  async handleMessage(message, sender, sendResponse) {
    try {
      switch (message.action) {
        case "CHECK_MEETING_STATUS":
          const status = this.checkMeetingStatus();
          sendResponse({ isInMeeting: status });
          break;

        case "SHOW_RECORDING_PROMPT":
          this.showRecordingPrompt();
          sendResponse({ success: true });
          break;

        case "HIDE_RECORDING_PROMPT":
          this.hideRecordingPrompt();
          sendResponse({ success: true });
          break;

        case "RECORDING_STARTED":
          this.showRecordingStatus();
          this.isRecording = true;
          break;

        case "RECORDING_STOPPED":
          this.showProcessingStatus();
          this.isRecording = false;
          break;

        default:
          sendResponse({ success: false, error: "Unknown action" });
      }
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
  }

  startMeetingDetection() {
    // Use MutationObserver to detect when user joins/leaves meeting
    this.meetingDetector = new MutationObserver(() => {
      const wasInMeeting = this.isInMeeting;
      const isNowInMeeting = this.checkMeetingStatus();

      if (!wasInMeeting && isNowInMeeting) {
        // User just joined a meeting
        this.onMeetingJoin();
      } else if (wasInMeeting && !isNowInMeeting) {
        // User left the meeting
        this.onMeetingLeave();
      }
    });

    // Start observing
    this.meetingDetector.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "data-js-focus-visible"],
    });
  }

  checkMeetingStatus() {
    // Simple check: if we're on a Google Meet page, show the recording prompt
    const isInMeeting = window.location.href.includes("meet.google.com");

    console.log("🔍 Checking meeting status...");
    console.log("🔍 Current URL:", window.location.href);
    console.log("🔍 Is in meeting:", isInMeeting);

    this.isInMeeting = isInMeeting;
    return isInMeeting;
  }

  onMeetingJoin() {
    // Show recording prompt after a short delay
    setTimeout(() => {
      this.showRecordingPrompt();
    }, 2000);
  }

  onMeetingLeave() {
    // Hide recording prompt if visible
    this.hideRecordingPrompt();

    // Stop recording if active (but only if we're actually recording)
    if (this.isRecording) {
      chrome.runtime.sendMessage({ action: "STOP_RECORDING" });
      this.isRecording = false;
    }
  }

  showRecordingPrompt() {
    // Don't show if already visible
    if (this.recordingPrompt) {
      return;
    }

    // Create recording prompt
    this.recordingPrompt = document.createElement("div");
    this.recordingPrompt.id = "libremeet-recording-prompt";
    this.recordingPrompt.innerHTML = `
      <div class="libremeet-prompt-container">
        <div class="libremeet-prompt-content">
          <div class="libremeet-prompt-header">
            <span class="libremeet-icon">🎙️</span>
            <h3>LibreMeet Recording</h3>
          </div>
          <p>Would you like to record this meeting for transcription and summary?</p>
          <div class="libremeet-prompt-buttons">
            <button id="libremeet-start-recording" class="libremeet-btn libremeet-btn-primary">
              Start Recording
            </button>
            <button id="libremeet-dismiss" class="libremeet-btn libremeet-btn-secondary">
              Dismiss
            </button>
          </div>
        </div>
      </div>
    `;

    // Add styles
    this.addPromptStyles();

    // Add to page
    document.body.appendChild(this.recordingPrompt);

    // Add event listeners
    document
      .getElementById("libremeet-start-recording")
      .addEventListener("click", () => {
        this.startRecording();
      });

    document
      .getElementById("libremeet-dismiss")
      .addEventListener("click", () => {
        this.hideRecordingPrompt();
      });

    // Auto-hide after 30 seconds
    setTimeout(() => {
      this.hideRecordingPrompt();
    }, 30000);
  }

  hideRecordingPrompt() {
    if (this.recordingPrompt) {
      this.recordingPrompt.remove();
      this.recordingPrompt = null;
    }
  }

  async startRecording() {
    try {
      console.log("🎤 Start recording button clicked");

      // Send message to background script to start recording
      // The background script will get the current tab ID
      const response = await chrome.runtime.sendMessage({
        action: "START_RECORDING",
      });

      console.log("📥 Start recording response:", response);

      if (response.success) {
        console.log("✅ Start recording successful, setting state");
        this.hideRecordingPrompt();
        this.showRecordingStatus();
        this.isRecording = true; // Set recording state
        console.log("🔍 isRecording state set to:", this.isRecording);
      } else {
        console.log("❌ Start recording failed:", response.error);
        this.showError("Failed to start recording: " + response.error);
      }
    } catch (error) {
      console.log("❌ Error in startRecording:", error);
      this.showError("Failed to start recording");
    }
  }

  showRecordingStatus() {
    // Create recording status indicator
    const statusIndicator = document.createElement("div");
    statusIndicator.id = "libremeet-recording-status";
    statusIndicator.innerHTML = `
      <div class="libremeet-status-container">
        <div class="libremeet-status-content">
          <span class="libremeet-recording-dot"></span>
          <span>Recording...</span>
          <button id="libremeet-stop-recording" class="libremeet-btn libremeet-btn-danger">
            Stop Recording
          </button>
        </div>
      </div>
    `;

    // Add styles
    this.addStatusStyles();

    // Add to page
    document.body.appendChild(statusIndicator);

    // Add event listener
    document
      .getElementById("libremeet-stop-recording")
      .addEventListener("click", () => {
        this.stopRecording();
      });
  }

  async stopRecording() {
    try {
      console.log("🛑 Stop recording button clicked");
      console.log("🔍 isRecording state:", this.isRecording);

      // Prevent duplicate calls
      if (!this.isRecording) {
        console.log("❌ Not recording, ignoring stop request");
        return;
      }

      console.log("📤 Sending STOP_RECORDING message to background");
      const response = await chrome.runtime.sendMessage({
        action: "STOP_RECORDING",
      });

      console.log("📥 Received response:", response);

      if (response.success) {
        console.log("✅ Stop recording successful");
        this.hideRecordingStatus();
        this.showProcessingMessage();
        this.isRecording = false;

        // Show results in popup
        setTimeout(() => {
          chrome.runtime.sendMessage({
            action: "SHOW_RESULTS",
            data: response.data,
          });
        }, 1000);
      } else {
        console.log("❌ Stop recording failed:", response.error);
        this.showError("Failed to stop recording: " + response.error);
      }
    } catch (error) {
      console.log("❌ Error in stopRecording:", error);
      this.showError("Failed to stop recording");
    }
  }

  hideRecordingStatus() {
    const statusIndicator = document.getElementById(
      "libremeet-recording-status"
    );
    if (statusIndicator) {
      statusIndicator.remove();
    }
  }

  showProcessingMessage() {
    const processingMsg = document.createElement("div");
    processingMsg.id = "libremeet-processing";
    processingMsg.innerHTML = `
      <div class="libremeet-processing-container">
        <div class="libremeet-processing-content">
          <div class="libremeet-processing-spinner"></div>
          <span>Processing audio...</span>
        </div>
      </div>
    `;

    this.addProcessingStyles();
    document.body.appendChild(processingMsg);

    // Remove after 5 seconds
    setTimeout(() => {
      if (processingMsg.parentNode) {
        processingMsg.remove();
      }
    }, 5000);
  }

  showError(message) {
    const errorMsg = document.createElement("div");
    errorMsg.id = "libremeet-error";
    errorMsg.innerHTML = `
      <div class="libremeet-error-container">
        <div class="libremeet-error-content">
        <span>⚠️ ${message}</span>
        <button onclick="this.parentElement.parentElement.remove()">×</button>
      </div>
    </div>
    `;

    this.addErrorStyles();
    document.body.appendChild(errorMsg);

    // Auto-remove after 5 seconds
    setTimeout(() => {
      if (errorMsg.parentNode) {
        errorMsg.remove();
      }
    }, 5000);
  }

  addPromptStyles() {
    const style = document.createElement("style");
    style.textContent = `
      #libremeet-recording-prompt {
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
        background: white;
        border-radius: 12px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12);
        border: 1px solid #e1e5e9;
        font-family: 'Google Sans', Roboto, Arial, sans-serif;
        max-width: 320px;
        animation: libremeet-slide-in 0.3s ease-out;
      }

      .libremeet-prompt-container {
        padding: 20px;
      }

      .libremeet-prompt-header {
        display: flex;
        align-items: center;
        margin-bottom: 12px;
      }

      .libremeet-icon {
        font-size: 24px;
        margin-right: 12px;
      }

      .libremeet-prompt-header h3 {
        margin: 0;
        font-size: 16px;
        font-weight: 500;
        color: #202124;
      }

      .libremeet-prompt-content p {
        margin: 0 0 16px 0;
        font-size: 14px;
        color: #5f6368;
        line-height: 1.4;
      }

      .libremeet-prompt-buttons {
        display: flex;
        gap: 8px;
      }

      .libremeet-btn {
        padding: 8px 16px;
        border-radius: 6px;
        border: none;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
      }

      .libremeet-btn-primary {
        background: #1a73e8;
        color: white;
      }

      .libremeet-btn-primary:hover {
        background: #1557b0;
      }

      .libremeet-btn-secondary {
        background: #f1f3f4;
        color: #5f6368;
      }

      .libremeet-btn-secondary:hover {
        background: #e8eaed;
      }

      @keyframes libremeet-slide-in {
        from {
          opacity: 0;
          transform: translateX(100%);
        }
        to {
          opacity: 1;
          transform: translateX(0);
        }
      }
    `;
    document.head.appendChild(style);
  }

  addStatusStyles() {
    const style = document.createElement("style");
    style.textContent = `
      #libremeet-recording-status {
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
        background: #fce8e6;
        border: 1px solid #f28b82;
        border-radius: 8px;
        padding: 12px 16px;
        font-family: 'Google Sans', Roboto, Arial, sans-serif;
        font-size: 14px;
        color: #d93025;
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .libremeet-recording-dot {
        width: 8px;
        height: 8px;
        background: #d93025;
        border-radius: 50%;
        animation: libremeet-pulse 1.5s infinite;
      }

      .libremeet-btn-danger {
        background: #d93025;
        color: white;
        padding: 4px 8px;
        border-radius: 4px;
        border: none;
        font-size: 12px;
        cursor: pointer;
        margin-left: 8px;
      }

      @keyframes libremeet-pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.5; }
      }
    `;
    document.head.appendChild(style);
  }

  addProcessingStyles() {
    const style = document.createElement("style");
    style.textContent = `
      #libremeet-processing {
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
        background: #e8f0fe;
        border: 1px solid #4285f4;
        border-radius: 8px;
        padding: 12px 16px;
        font-family: 'Google Sans', Roboto, Arial, sans-serif;
        font-size: 14px;
        color: #1967d2;
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .libremeet-processing-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid #4285f4;
        border-top: 2px solid transparent;
        border-radius: 50%;
        animation: libremeet-spin 1s linear infinite;
      }

      @keyframes libremeet-spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
    `;
    document.head.appendChild(style);
  }

  addErrorStyles() {
    const style = document.createElement("style");
    style.textContent = `
      #libremeet-error {
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 10000;
        background: #fce8e6;
        border: 1px solid #f28b82;
        border-radius: 8px;
        padding: 12px 16px;
        font-family: 'Google Sans', Roboto, Arial, sans-serif;
        font-size: 14px;
        color: #d93025;
        display: flex;
        align-items: center;
        gap: 8px;
      }

      #libremeet-error button {
        background: none;
        border: none;
        color: #d93025;
        font-size: 18px;
        cursor: pointer;
        padding: 0;
        margin-left: 8px;
      }
    `;
    document.head.appendChild(style);
  }
}

// Initialize content script
const libreMeetContent = new LibreMeetContentScript();
