# LibreMeet 🎙️

**State-of-the-art Chrome extension for Google Meet recording and AI-powered transcription.**

LibreMeet automatically detects when you join a Google Meet call, records the audio, and transcribes it using OpenAI's Whisper - all while prioritizing privacy and open-source architecture.

## ✨ Features

- **🎯 Auto-detection**: Automatically detects when you join Google Meet calls
- **🔒 Privacy-first**: All processing happens locally or on your own server
- **📝 AI Transcription**: High-quality speech-to-text using Whisper

- **💾 Download Results**: Save transcripts as text files
- **🚀 Open Source**: Fully transparent and customizable
- **🆓 Completely Free**: No API keys or paid services required

## 🏗️ Architecture

```
LibreMeet/
├── extension/          # Chrome extension
│   ├── manifest.json   # Extension manifest
│   ├── background.js   # Service worker
│   ├── content.js      # Content script
│   ├── popup.html      # UI interface
│   ├── popup.js        # Popup logic
│   └── styles.css      # Styling
└── backend/           # Python server
    ├── app.py         # FastAPI server
    ├── models/        # AI models
    └── requirements.txt
```

## 🚀 Quick Start

### Backend Setup

```bash
cd backend
python -m uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

### Extension Setup

1. Open Chrome and go to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" and select the `extension` folder
4. The LibreMeet extension should now appear in your extensions list

### Usage

1. Join a Google Meet meeting
2. The extension will automatically detect the meeting and show a recording prompt
3. Click "Start Recording" to begin recording
4. Click "Stop Recording" when done
5. The audio will be processed and saved locally

## 📁 Local Storage

Transcripts are now saved locally in the `backend/transcripts/` directory as JSON files. Each transcript includes:

- **Transcript**: Full text transcription
- **Metadata**: Duration, word count, processing time, timestamp

### Viewing Transcripts

Use the included viewer script:

```bash
cd backend
python view_transcripts.py          # List all transcripts
python view_transcripts.py list     # List all transcripts
python view_transcripts.py <id>     # View specific transcript
```

### API Endpoints

- `GET /transcripts` - List all saved transcripts
- `GET /transcripts/{id}` - Get specific transcript
- `DELETE /transcripts/{id}` - Delete specific transcript

## 🔧 Troubleshooting

### AudioContext Warning

If you see this warning in the browser console:

```
The AudioContext was not allowed to start. It must be resumed (or created) after a user gesture on the page.
```

**This is normal and expected.** The warning appears because Chrome's autoplay policy requires audio contexts to be created after user interaction. Since LibreMeet creates the audio context when you click "Start Recording", this warning is harmless and recording will work correctly.

### Common Issues

1. **Extension not detecting meetings**: Make sure you're on a Google Meet page
2. **Recording not starting**: Check that microphone permissions are granted
3. **Backend errors**: Ensure the backend server is running on port 8000
4. **Model loading issues**: Check the backend logs for model download progress

## 📋 Requirements

### Backend Server

- Python 3.8+
- 4GB+ RAM (8GB+ recommended)
- GPU optional but recommended for faster processing

### Chrome Extension

- Google Chrome 88+
- Microphone permissions
- Tab capture permissions

## 🔧 Configuration

### Backend Configuration

Edit `backend/app.py` to customize:

```python
# Model settings
transcriber = WhisperTranscriber(model_name="base")  # tiny, base, small, medium, large
summarizer = MeetingSummarizer(model_name="facebook/bart-large-cnn")

# Device settings
transcriber.set_device("auto")  # auto, cpu, cuda
summarizer.set_device("auto")
```

### Extension Configuration

Edit `extension/manifest.json` to customize:

```json
{
  "host_permissions": [
    "https://meet.google.com/*",
    "http://localhost:8000/*",
    "https://your-backend-domain.com/*"
  ]
}
```

## 📦 Dependencies

### Core Dependencies (Latest Versions)

- **FastAPI 0.109.2** - Modern web framework
- **Uvicorn 0.27.1** - ASGI server
- **PyTorch 2.2.0** - Deep learning framework
- **Faster Whisper 0.10.0** - Optimized speech recognition
- **Transformers 4.37.2** - HuggingFace AI models
- **Pydantic 2.6.1** - Data validation

### Compatibility Notes

- All dependencies are tested and compatible
- GPU support for CUDA 12.1+ (optional)
- CPU fallback available for all models
- Automatic model downloading on first run

## 🎯 Model Recommendations

### Whisper Models (Transcription)

- **tiny** (~39MB): Fastest, lowest accuracy
- **base** (~74MB): Good balance ⭐ **Recommended**
- **small** (~244MB): Better accuracy
- **medium** (~769MB): Best accuracy
- **large** (~1550MB): Expert level

### Summarization Models

- **facebook/bart-large-cnn**: Fast, good quality ⭐ **Recommended**
- **google/pegasus-large**: High quality
- **google/pegasus-xsum**: Best quality

## 🔒 Privacy & Security

- **No data storage**: Audio is processed and immediately deleted
- **Local processing**: All AI models run on your server
- **No third-party APIs**: No OpenAI or Google API keys required
- **HTTPS required**: Secure communication between extension and server
- **User consent**: Recording only happens with explicit user permission

## 🛠️ Development

### Backend Development

```bash
cd backend
pip install -r requirements.txt
python app.py
```

### Extension Development

1. Make changes to files in `extension/`
2. Go to `chrome://extensions/`
3. Click "Reload" on LibreMeet extension
4. Test changes

### Testing

```bash
# Backend tests
cd backend
pytest

# Extension tests (manual)
# Load extension and test functionality
```

## 📊 Performance

### Processing Times (CPU)

- **tiny model**: ~2-5 seconds per minute of audio
- **base model**: ~5-10 seconds per minute of audio
- **small model**: ~10-20 seconds per minute of audio

### Processing Times (GPU)

- **base model**: ~1-3 seconds per minute of audio
- **small model**: ~3-8 seconds per minute of audio

### Memory Usage

- **tiny model**: ~1GB RAM
- **base model**: ~2GB RAM
- **small model**: ~4GB RAM

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [OpenAI Whisper](https://github.com/openai/whisper) for speech recognition
- [HuggingFace Transformers](https://huggingface.co/transformers/) for summarization
- [Faster Whisper](https://github.com/guillaumekln/faster-whisper) for optimized inference
- [FastAPI](https://fastapi.tiangolo.com/) for the backend API

## 🆘 Support

- **Issues**: Create an issue on GitHub
- **Discussions**: Use GitHub Discussions
- **Documentation**: Check the [Wiki](https://github.com/your-repo/wiki)

## 🔧 Troubleshooting

### TabCapture API Issues

If you get the error "Tab capture capture method not available":

1. **Reload the extension completely**:

   ```bash
   # Go to chrome://extensions/
   # Click "Remove" on LibreMeet
   # Click "Load unpacked" and select extension/ folder
   ```

2. **Check permissions**:

   - Click on LibreMeet extension icon
   - Click "Details"
   - Ensure "tabCapture" permission is granted

3. **Debug the issue**:

   - Go to `chrome://extensions/`
   - Click "Details" on LibreMeet
   - Click "Service Worker"
   - Run the debug script: `debug_tabcapture.js`

4. **Alternative installation**:
   ```bash
   # If tabCapture still doesn't work
   cd backend
   pip install -r requirements-minimal.txt
   python app.py
   ```

### Common Issues

- **"window is not defined"**: Service worker issue - reload extension
- **"chrome.tabs.query is not a function"**: Content script API access - fixed in latest version
- **"sentencepiece build error"**: Use `requirements-minimal.txt` instead
- **"Permission denied"**: Grant all permissions in extension settings

## 🔄 Roadmap

- [ ] Speaker diarization
- [ ] Meeting history storage
- [ ] Export to Notion/Drive
- [ ] Offline mode with WebAssembly
- [ ] Multiple language support
- [ ] Real-time transcription
- [ ] Meeting analytics dashboard

---

**Made with ❤️ for the open-source community**
