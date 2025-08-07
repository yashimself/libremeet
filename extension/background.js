// LibreMeet Chrome Extension - Background Service Worker
// Handles tab capture, recording, and communication with content scripts

class LibreMeetRecorder {
  constructor() {
    this.isRecording = false;
    this.isStopping = false;
    this.isInitialized = false;
    this.currentTabId = null;
    this.recordingStartTime = null;
    this.recordingDuration = 0;
  }

  init() {
    console.log("🔍 Checking API availability...");
    this.checkAPIAvailability();

    // Listen for messages from content script
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message, sender, sendResponse);
      return true; // Keep the message channel open for async response
    });

    // Listen for tab updates to detect when user enters/exits Google Meet
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (
        changeInfo.status === "complete" &&
        tab.url &&
        tab.url.includes("meet.google.com")
      ) {
        this.handleMeetTabUpdate(tabId, tab);
      }
    });

    console.log("✅ LibreMeetRecorder initialized");
  }

  checkAPIAvailability() {
    const requiredAPIs = [
      "chrome.scripting",
      "chrome.tabs",
      "chrome.runtime",
      "chrome.action",
    ];

    const missingAPIs = requiredAPIs.filter((api) => {
      const parts = api.split(".");
      let obj = chrome;
      for (const part of parts.slice(1)) {
        if (!obj[part]) return true;
        obj = obj[part];
      }
      return false;
    });

    if (missingAPIs.length > 0) {
      console.error("❌ Missing required APIs:", missingAPIs);
    } else {
      console.log("✅ All required APIs are available");
    }
  }

  async handleMessage(message, sender, sendResponse) {
    console.log("📨 Received message:", message.action);

    try {
      switch (message.action) {
        case "START_RECORDING":
          console.log("📤 Starting recording...");
          const result = await this.startRecording(sender.tab.id);
          sendResponse(result);
          break;

        case "STOP_RECORDING":
          console.log("📤 Stopping recording...");
          const stopResult = await this.stopRecording();
          sendResponse(stopResult);
          break;

        case "AUDIO_RECORDED":
          console.log("📤 Processing recorded audio...");
          await this.processRecordedAudio(message);
          sendResponse({ success: true });
          break;

        default:
          console.log("❌ Unknown message action:", message.action);
          sendResponse({ success: false, error: "Unknown action" });
      }
    } catch (error) {
      console.error("❌ Error handling message:", error);
      sendResponse({ success: false, error: error.message });
    }
  }

  async handleMeetTabUpdate(tabId, tab) {
    console.log("🔍 Meet tab updated:", tabId);
    // Could add logic here to automatically start recording when entering a meeting
  }

  async checkIfInMeeting(tabId) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tabId },
        function: () => {
          // Check if we're in a Google Meet call
          const isInMeeting =
            window.location.href.includes("meet.google.com") &&
            (document.querySelector('[data-mdc-dialog-action="leave"]') ||
              document.querySelector('[data-mdc-dialog-action="end-call"]') ||
              document.querySelector('[aria-label*="Leave call"]') ||
              document.querySelector('[aria-label*="End call"]'));

          return { isInMeeting: !!isInMeeting };
        },
      });

      return results[0]?.result?.isInMeeting || false;
    } catch (error) {
      console.error("❌ Error checking if in meeting:", error);
      return false;
    }
  }

  async startRecording(tabId) {
    if (this.isRecording) {
      return { success: false, error: "Already recording" };
    }

    try {
      // Basic checks
      if (typeof chrome === "undefined") {
        throw new Error("Chrome extension APIs not available");
      }

      if (typeof chrome.scripting === "undefined") {
        throw new Error(
          "Scripting API not available. Please check permissions and reload the extension."
        );
      }

      // Get the tab to capture
      const tab = await chrome.tabs.get(tabId);

      // Inject recording script into the tab
      const results = await chrome.scripting.executeScript({
        target: { tabId: tabId },
        function: () => {
          // Check if already recording or script already injected
          if (window.libremeetMediaRecorder || window.libremeetScriptInjected) {
            return {
              success: false,
              error: "Already recording or script already injected",
            };
          }

          // Mark script as injected
          window.libremeetScriptInjected = true;

          // This function runs in the context of the web page
          return new Promise(async (resolve, reject) => {
            try {
              console.log("🎤 Starting microphone audio capture...");

              // Get microphone audio
              const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                  sampleRate: 44100,
                  channelCount: 1,
                },
                video: false,
              });

              console.log("✅ Microphone access granted");

              // Create MediaRecorder with the microphone stream
              let mimeType = "audio/webm;codecs=opus";
              if (!MediaRecorder.isTypeSupported(mimeType)) {
                mimeType = "audio/webm";
                if (!MediaRecorder.isTypeSupported(mimeType)) {
                  mimeType = "audio/mp4";
                  if (!MediaRecorder.isTypeSupported(mimeType)) {
                    mimeType = "";
                  }
                }
              }

              const mediaRecorder = new MediaRecorder(
                stream,
                mimeType ? { mimeType } : {}
              );

              console.log(
                "🎤 MediaRecorder created, state:",
                mediaRecorder.state
              );
              console.log("🎤 Stream tracks:", stream.getTracks().length);

              // Detailed audio track debugging
              const audioTracks = stream.getAudioTracks();
              console.log("🎤 Audio tracks found:", audioTracks.length);

              if (audioTracks.length > 0) {
                const audioTrack = audioTracks[0];
                console.log("🎤 Audio track enabled:", audioTrack.enabled);
                console.log("🎤 Audio track muted:", audioTrack.muted);
                console.log(
                  "🎤 Audio track readyState:",
                  audioTrack.readyState
                );
                console.log(
                  "🎤 Audio track settings:",
                  audioTrack.getSettings()
                );
              } else {
                console.log("❌ No audio tracks found in stream!");
              }

              console.log("🎤 Using MIME type:", mimeType);

              const audioChunks = [];

              mediaRecorder.ondataavailable = (event) => {
                console.log("📊 Data available, chunk size:", event.data.size);
                console.log("📊 Data type:", event.data.type);
                console.log("📊 MediaRecorder state:", mediaRecorder.state);

                if (event.data.size > 0) {
                  audioChunks.push(event.data);
                  console.log("✅ Chunk added to collection");
                } else {
                  console.log("⚠️ Empty chunk received");
                }
              };

              mediaRecorder.onstop = async () => {
                console.log("🛑 MediaRecorder onstop triggered");
                console.log("📊 Audio chunks collected:", audioChunks.length);

                // Stop all tracks
                stream.getTracks().forEach((track) => track.stop());

                // Create final audio blob
                const audioBlob = new Blob(audioChunks, {
                  type: mimeType || "audio/webm",
                });

                console.log("📊 Audio blob created, size:", audioBlob.size);
                console.log("📊 Audio blob type:", audioBlob.type);

                console.log(
                  "📤 Sending AUDIO_RECORDED message from injected script"
                );
                console.log("📊 Audio blob size:", audioBlob.size);
                console.log("📊 Audio blob type:", audioBlob.type);

                // Convert blob to ArrayBuffer for transmission
                const arrayBuffer = await audioBlob.arrayBuffer();

                // Send audio data to background script for processing
                console.log(
                  "📤 Sending AUDIO_RECORDED message to background script"
                );
                chrome.runtime.sendMessage({
                  action: "AUDIO_RECORDED",
                  audioData: Array.from(new Uint8Array(arrayBuffer)),
                  audioFormat: mimeType
                    ? mimeType.split("/")[1].split(";")[0]
                    : "webm",
                  duration: 0,
                });
              };

              // Start recording
              console.log("🎤 Starting MediaRecorder...");
              mediaRecorder.start(1000);
              console.log(
                "✅ MediaRecorder started, state:",
                mediaRecorder.state
              );

              // Test audio levels after a short delay
              setTimeout(() => {
                console.log("🎤 Testing audio levels...");
                const audioContext = new (window.AudioContext ||
                  window.webkitAudioContext)();
                const source = audioContext.createMediaStreamSource(stream);
                const analyser = audioContext.createAnalyser();
                source.connect(analyser);

                const dataArray = new Uint8Array(analyser.frequencyBinCount);
                analyser.getByteFrequencyData(dataArray);

                const average =
                  dataArray.reduce((a, b) => a + b) / dataArray.length;
                console.log("🎤 Audio level average:", average);

                if (average > 10) {
                  console.log("✅ Audio is being captured");
                } else {
                  console.log("⚠️ Low audio levels detected");
                }
              }, 2000);

              // Store reference for stopping
              window.libremeetMediaRecorder = mediaRecorder;
              console.log(
                "💾 MediaRecorder stored in window.libremeetMediaRecorder"
              );

              resolve({ success: true, message: "Recording started" });
            } catch (error) {
              console.error("❌ Error setting up audio:", error);
              reject({ success: false, error: error.message });
            }
          });
        },
      });

      if (
        results &&
        results[0] &&
        results[0].result &&
        results[0].result.success
      ) {
        // Test if the injected script is actually working
        const testResults = await chrome.scripting.executeScript({
          target: { tabId: tabId },
          function: () => {
            return {
              hasMediaRecorder: !!window.libremeetMediaRecorder,
              mediaRecorderState: window.libremeetMediaRecorder
                ? window.libremeetMediaRecorder.state
                : "undefined",
            };
          },
        });

        this.isRecording = true;
        this.currentTabId = tabId;
        this.recordingStartTime = Date.now();

        // Update badge
        chrome.action.setBadgeText({ text: "REC" });
        chrome.action.setBadgeBackgroundColor({ color: "#ff0000" });

        return { success: true, message: "Recording started successfully" };
      } else {
        throw new Error("Failed to start recording in tab");
      }
    } catch (error) {
      throw error;
    }
  }

  async stopRecording() {
    if (!this.isRecording) {
      return { success: false, error: "Not currently recording" };
    }

    try {
      this.isStopping = true;

      // Execute script to stop recording in the tab
      const results = await chrome.scripting.executeScript({
        target: { tabId: this.currentTabId },
        function: () => {
          console.log("🛑 Stop recording script executed");

          if (window.libremeetMediaRecorder) {
            console.log(
              "🔍 MediaRecorder exists:",
              !!window.libremeetMediaRecorder
            );
            console.log(
              "🔍 MediaRecorder state:",
              window.libremeetMediaRecorder.state
            );
            console.log(
              "🔍 MediaRecorder object:",
              window.libremeetMediaRecorder
            );

            if (window.libremeetMediaRecorder.state === "recording") {
              console.log(
                "🔍 Before stop - state:",
                window.libremeetMediaRecorder.state
              );
              window.libremeetMediaRecorder.stop();
              console.log(
                "🔍 After stop - state:",
                window.libremeetMediaRecorder.state
              );
              console.log("✅ Found MediaRecorder, stopping...");
            } else {
              console.log("⚠️ MediaRecorder not in recording state");
            }

            // Clear the reference
            window.libremeetMediaRecorder = null;
            console.log("✅ MediaRecorder stopped and nullified");
          } else {
            console.log("❌ No MediaRecorder found");
          }

          // Clear the script injection flag
          window.libremeetScriptInjected = false;
        },
      });

      // Reset state
      this.isRecording = false;
      this.isStopping = false;
      this.currentTabId = null;
      this.recordingStartTime = null;

      // Update badge
      chrome.action.setBadgeText({ text: "" });

      return { success: true, message: "Recording stopped successfully" };
    } catch (error) {
      console.error("❌ Error stopping recording:", error);
      return { success: false, error: error.message };
    }
  }

  async processRecordedAudio(message) {
    try {
      console.log("📤 Processing recorded audio...");

      // Convert array back to ArrayBuffer
      const audioData = new Uint8Array(message.audioData);
      const audioBlob = new Blob([audioData], {
        type: `audio/${message.audioFormat}`,
      });

      console.log("📊 Audio blob size:", audioBlob.size);
      console.log("📊 Audio format:", message.audioFormat);

      // Upload to backend
      const result = await this.uploadAudioFile(audioBlob, message.audioFormat);

      if (result.success) {
        console.log("✅ Audio processed successfully:", result.transcript_id);
      } else {
        console.error("❌ Failed to process audio:", result.error);
      }
    } catch (error) {
      console.error("❌ Error processing recorded audio:", error);
    }
  }

  async uploadAudioFile(audioBlob, audioFormat) {
    try {
      console.log("📤 Starting upload...");

      // Create FormData for multipart upload
      const formData = new FormData();
      formData.append("file", audioBlob, `recording.${audioFormat}`);
      formData.append("duration", this.getRecordingDuration().toString());

      // Upload to backend
      const response = await fetch("http://localhost:8000/transcribe-file", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      console.log("✅ Upload successful:", result);

      return result;
    } catch (error) {
      console.error("❌ Upload failed:", error);
      return { success: false, error: error.message };
    }
  }

  getRecordingDuration() {
    if (!this.recordingStartTime) return 0;
    return Math.floor((Date.now() - this.recordingStartTime) / 1000);
  }
}

// Initialize the recorder when the extension loads
const recorder = new LibreMeetRecorder();
recorder.init();

// Handle extension installation/update
chrome.runtime.onInstalled.addListener(() => {
  console.log("Extension installed/updated...");
});
