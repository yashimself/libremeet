#!/usr/bin/env python3
"""
LibreMeet Backend Server
FastAPI application for audio processing and transcription
"""

import base64
import json
import os
import tempfile
import time
from datetime import datetime
from pathlib import Path
from typing import Optional

import torch
import uvicorn
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from faster_whisper import WhisperModel
from pydantic import BaseModel
from transformers import pipeline

# Initialize FastAPI app
app = FastAPI(
    title="LibreMeet Backend",
    description="Audio processing and transcription API",
    version="1.0.0"
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# WhisperTranscriber class definition


class WhisperTranscriber:
    """Wrapper for faster-whisper model for audio transcription"""

    def __init__(self, model_name: str = "large-v3", device: str = "auto"):
        """
        Initialize WhisperTranscriber

        Args:
            model_name: Whisper model size (tiny, base, small, medium, large-v3)
            device: Device to run model on (auto, cpu, cuda)
        """
        self.model_name = model_name
        self.device = device
        self.model = None
        self.is_model_loaded = False

    def load_model(self):
        """Load the Whisper model"""
        if self.is_model_loaded:
            return

        print(f"Loading Whisper model: {self.model_name}")
        start_time = time.time()

        try:
            # Determine device
            if self.device == "auto":
                if torch.cuda.is_available():
                    self.device = "cuda"
                    compute_type = "float16"
                else:
                    self.device = "cpu"
                    compute_type = "int8"
            else:
                compute_type = "float16" if self.device == "cuda" else "int8"

            # Load model
            self.model = WhisperModel(
                model_size_or_path=self.model_name,
                device=self.device,
                compute_type=compute_type,
                download_root="./models",
                local_files_only=False,
                cpu_threads=4,  # Optimize CPU usage
                num_workers=1    # Reduce memory usage
            )

            self.is_model_loaded = True
            load_time = time.time() - start_time
            print(f"Whisper model loaded in {load_time:.2f}s on {self.device}")

        except Exception as e:
            print(f"Error loading Whisper model: {e}")
            # Fallback to CPU if CUDA fails
            if self.device == "cuda":
                print("Falling back to CPU...")
                self.device = "cpu"
                self.load_model()
            else:
                raise e

    def is_ready(self) -> bool:
        """Check if model is loaded and ready"""
        return self.is_model_loaded and self.model is not None

    async def transcribe(self, audio_path: str) -> str:
        """
        Transcribe audio file

        Args:
            audio_path: Path to audio file

        Returns:
            Transcribed text
        """
        if not self.is_ready():
            raise RuntimeError("Whisper model not loaded")

        if not os.path.exists(audio_path):
            raise FileNotFoundError(f"Audio file not found: {audio_path}")

        try:
            print(f"Transcribing: {audio_path}")
            start_time = time.time()

            # Transcribe audio with better accuracy settings
            segments, info = self.model.transcribe(
                audio_path,
                language="en",  # Force English for better accuracy
                beam_size=5,    # Better accuracy (default is 5)
                best_of=5,      # Better accuracy (default is 5)
                temperature=0.0,  # Deterministic output
                compression_ratio_threshold=2.4,
                log_prob_threshold=-1.0,
                no_speech_threshold=0.3,  # More sensitive to speech
                condition_on_previous_text=True,  # Better context
                initial_prompt=None,
                word_timestamps=False  # Save memory
            )

            # Combine segments into full transcript
            transcript = ""
            for segment in segments:
                transcript += segment.text + " "

            # Clean up transcript
            transcript = self._clean_transcript(transcript)

            transcription_time = time.time() - start_time
            print(f"Transcription completed in {transcription_time:.2f}s")
            print(
                f"Detected language: {info.language} (confidence: {info.language_probability:.2f})")

            return transcript

        except Exception as e:
            print(f"Error during transcription: {e}")
            raise

    def _clean_transcript(self, transcript: str) -> str:
        """Clean and format transcript"""
        # Remove extra whitespace
        transcript = " ".join(transcript.split())

        # Remove common transcription artifacts
        transcript = transcript.replace(" [BLANK_AUDIO]", "")
        transcript = transcript.replace(" [MUSIC]", "")
        transcript = transcript.replace(" [NOISE]", "")

        return transcript.strip()

    def get_model_info(self) -> dict:
        """Get model information"""
        return {
            "model_name": self.model_name,
            "device": self.device,
            "is_loaded": self.is_model_loaded,
            "is_ready": self.is_ready()
        }


# LightweightSummarizer class definition
class LightweightSummarizer:
    """Lightweight summarization using a small model with good prompts"""

    def __init__(self, model_name: str = "facebook/bart-base", device: str = "auto"):
        """
        Initialize LightweightSummarizer

        Args:
            model_name: HuggingFace model name for summarization
            device: Device to run model on (auto, cpu, cuda)
        """
        self.model_name = model_name
        self.device = device
        self.summarizer = None
        self.is_model_loaded = False

    def load_model(self):
        """Load the summarization model"""
        if self.is_model_loaded:
            return

        print(f"Loading summarization model: {self.model_name}")
        start_time = time.time()

        try:
            # Determine device
            if self.device == "auto":
                if torch.cuda.is_available():
                    self.device = "cuda"
                else:
                    self.device = "cpu"

            # Load model
            self.summarizer = pipeline(
                "summarization",
                model=self.model_name,
                device=0 if self.device == "cuda" else -1,
                max_length=150,  # Keep summaries concise
                min_length=30,   # Ensure meaningful summaries
                do_sample=False,  # Deterministic output
                truncation=True
            )

            self.is_model_loaded = True
            load_time = time.time() - start_time
            print(
                f"Summarization model loaded in {load_time:.2f}s on {self.device}")

        except Exception as e:
            print(f"Error loading summarization model: {e}")
            raise e

    def is_ready(self) -> bool:
        """Check if model is loaded and ready"""
        return self.is_model_loaded and self.summarizer is not None

    def summarize(self, text: str) -> str:
        """
        Summarize text with a well-crafted prompt

        Args:
            text: Text to summarize

        Returns:
            Summarized text
        """
        if not self.is_ready():
            raise RuntimeError("Summarization model not loaded")

        if not text or text.strip() == "":
            return "No content to summarize."

        try:
            print(f"Summarizing text ({len(text)} characters)...")
            start_time = time.time()

            # Split text into chunks if too long (max 1024 tokens)
            max_chunk_length = 1000
            if len(text) > max_chunk_length:
                # Split into chunks and summarize each
                chunks = [text[i:i+max_chunk_length]
                          for i in range(0, len(text), max_chunk_length)]
                summaries = []

                for chunk in chunks:
                    result = self.summarizer(
                        chunk, max_length=100, min_length=20)
                    summaries.append(result[0]['summary_text'])

                # Combine summaries
                combined_summary = " ".join(summaries)

                # Final summary of combined summaries
                final_result = self.summarizer(
                    combined_summary, max_length=150, min_length=30)
                summary = final_result[0]['summary_text']
            else:
                # Direct summarization
                result = self.summarizer(text, max_length=150, min_length=30)
                summary = result[0]['summary_text']

            # Clean up summary
            summary = self._clean_summary(summary)

            summarization_time = time.time() - start_time
            print(f"Summarization completed in {summarization_time:.2f}s")
            print(f"Summary length: {len(summary)} characters")

            return summary

        except Exception as e:
            print(f"Error during summarization: {e}")
            # Fallback to simple extraction
            return self._fallback_summary(text)

    def _clean_summary(self, summary: str) -> str:
        """Clean and format summary"""
        # Remove extra whitespace
        summary = " ".join(summary.split())

        # Ensure proper sentence structure
        if summary and not summary.endswith(('.', '!', '?')):
            summary += "."

        return summary.strip()

    def _fallback_summary(self, text: str) -> str:
        """Simple fallback summarization when model fails"""
        sentences = text.split('.')
        if len(sentences) <= 3:
            return text

        # Take first 2 sentences and last sentence
        key_sentences = sentences[:2] + sentences[-1:]
        return '. '.join(key_sentences) + '.'

    def get_model_info(self) -> dict:
        """Get model information"""
        return {
            "model_name": self.model_name,
            "device": self.device,
            "is_loaded": self.is_model_loaded,
            "is_ready": self.is_ready()
        }


# Initialize transcriber and summarizer
transcriber = WhisperTranscriber()
summarizer = LightweightSummarizer()

# Track if models are loaded
_model_loaded = False
_summarizer_loaded = False

# Create directories
TRANSCRIPTS_DIR = Path("./transcripts")
TRANSCRIPTS_DIR.mkdir(exist_ok=True)

MODELS_DIR = Path("./models")
MODELS_DIR.mkdir(exist_ok=True)

# Create debug directory for raw audio
DEBUG_DIR = Path("./debug")
DEBUG_DIR.mkdir(exist_ok=True)


@app.on_event("startup")
async def startup_event():
    """Load models on server startup"""
    global _model_loaded, _summarizer_loaded

    print("Starting LibreMeet Backend Server...")

    # Load Whisper model
    if not _model_loaded:
        print("Loading Whisper model...")
        try:
            transcriber.load_model()
            _model_loaded = True
            print("✅ Whisper model loaded successfully")
        except Exception as e:
            print(f"❌ Error loading Whisper model: {e}")
            print("⚠️ Server will start but transcription may not be available")

    # Load summarization model
    if not _summarizer_loaded:
        print("Loading summarization model...")
        try:
            summarizer.load_model()
            _summarizer_loaded = True
            print("✅ Summarization model loaded successfully")
        except Exception as e:
            print(f"❌ Error loading summarization model: {e}")
            print("⚠️ Server will start but summarization may not be available")


class AudioProcessRequest(BaseModel):
    audio_data: str  # Base64 encoded audio
    audio_format: str = "webm"
    duration: Optional[int] = None


class AudioProcessResponse(BaseModel):
    success: bool
    transcript_id: Optional[str] = None
    transcript: Optional[str] = None
    summary: Optional[str] = None
    error: Optional[str] = None


class TranscriptData(BaseModel):
    id: str
    timestamp: str
    transcript: str
    duration: int
    processing_time: float
    word_count: int


def save_debug_audio(audio_bytes: bytes, audio_format: str, request_id: str):
    """Save raw audio data for debugging"""
    try:
        # Create debug filename with timestamp
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        debug_filename = f"debug_audio_{request_id}_{timestamp}.{audio_format}"
        debug_path = DEBUG_DIR / debug_filename

        with open(debug_path, 'wb') as f:
            f.write(audio_bytes)

        print(f"🔍 Debug audio saved: {debug_path}")
        print(f"📊 Debug file size: {len(audio_bytes)} bytes")
        return debug_path
    except Exception as e:
        print(f"❌ Error saving debug audio: {e}")
        return None


def save_transcript(transcript: str, duration: int, processing_time: float, word_count: int) -> str:
    """Save transcript to local storage and return transcript ID"""
    transcript_id = f"transcript_{datetime.now().strftime('%Y%m%d_%H%M%S')}"

    transcript_data = TranscriptData(
        id=transcript_id,
        timestamp=datetime.now().isoformat(),
        transcript=transcript,
        duration=duration,
        processing_time=processing_time,
        word_count=word_count
    )

    # Save to JSON file
    transcript_file = TRANSCRIPTS_DIR / f"{transcript_id}.json"
    with open(transcript_file, 'w', encoding='utf-8') as f:
        json.dump(transcript_data.dict(), f, indent=2, ensure_ascii=False)

    print(f"✅ Transcript saved: {transcript_id}")
    return transcript_id


@app.get("/")
async def root():
    """Health check endpoint"""
    return {
        "message": "LibreMeet Backend API",
        "version": "1.0.0",
        "status": "healthy",
        "focus": "transcription"
    }


@app.get("/health")
async def health_check():
    """Detailed health check"""
    return {
        "status": "healthy",
        "models": {
            "whisper": {
                "ready": transcriber.is_ready(),
                "model_name": transcriber.model_name,
                "device": transcriber.device
            },
            "summarizer": {
                "ready": summarizer.is_ready(),
                "model_name": summarizer.model_name,
                "device": summarizer.device
            }
        },
        "timestamp": time.time()
    }


@app.get("/test-cors")
async def test_cors():
    """Test endpoint for CORS debugging"""
    return {"message": "CORS test successful", "timestamp": datetime.now().isoformat()}


@app.post("/transcribe", response_model=AudioProcessResponse)
async def transcribe_audio(request: AudioProcessRequest):
    """
    Transcribe audio file to text (base64 version)

    Args:
        request: AudioProcessRequest containing base64 audio data

    Returns:
        AudioProcessResponse with transcript
    """
    start_time = time.time()
    request_id = datetime.now().strftime("%Y%m%d_%H%M%S_%f")[
        :-3]  # Include milliseconds

    try:
        # Decode base64 audio data
        print(f"📊 Received base64 data length: {len(request.audio_data)}")
        print(f"📊 First 100 chars: {request.audio_data[:100]}")
        print(f"📊 Last 100 chars: {request.audio_data[-100:]}")

        audio_bytes = base64.b64decode(request.audio_data)
        print(f"📊 Decoded audio data: {len(audio_bytes)} bytes")

        # Check if the decoded data looks like valid audio
        if len(audio_bytes) < 100:
            print(f"⚠️ Audio data seems too small: {len(audio_bytes)} bytes")
        else:
            print(
                f"✅ Audio data size looks reasonable: {len(audio_bytes)} bytes")

        # Save debug audio file
        file_extension = request.audio_format.split(
            ';')[0] if ';' in request.audio_format else request.audio_format
        save_debug_audio(audio_bytes, file_extension, request_id)

        # Save to temporary file for processing
        with tempfile.NamedTemporaryFile(
            suffix=f".{file_extension}",
            delete=False
        ) as temp_file:
            temp_file.write(audio_bytes)
            temp_file_path = temp_file.name
            print(f"📁 Saved audio to: {temp_file_path}")
            print(f"📊 File size: {len(audio_bytes)} bytes")
            print(f"📊 Audio format: {request.audio_format}")
            print(f"📊 File extension: {file_extension}")

        # Check if file exists and has content
        if not os.path.exists(temp_file_path):
            raise HTTPException(
                status_code=400, detail="Failed to save audio file")

        file_size = os.path.getsize(temp_file_path)
        print(f"📊 Actual file size: {file_size} bytes")

        if file_size == 0:
            raise HTTPException(status_code=400, detail="Audio file is empty")

        try:
            # Transcribe audio
            print("Starting transcription...")
            if not transcriber.is_ready():
                raise RuntimeError(
                    "Whisper model not loaded. Please restart the server.")

            transcript = await transcriber.transcribe(temp_file_path)

            if not transcript or transcript.strip() == "":
                raise HTTPException(
                    status_code=400,
                    detail="No speech detected in audio"
                )

            print(f"📝 Transcript: {transcript}")
            print(f"📊 Transcript length: {len(transcript)} characters")

            # Calculate processing time
            processing_time = round(time.time() - start_time, 2)

            # Calculate word count
            word_count = len(transcript.split())

            # Save transcript locally
            transcript_id = save_transcript(
                transcript=transcript,
                duration=request.duration or 0,
                processing_time=processing_time,
                word_count=word_count
            )

            return AudioProcessResponse(
                success=True,
                transcript_id=transcript_id,
                transcript=transcript
            )

        finally:
            # Clean up temporary file
            if os.path.exists(temp_file_path):
                os.unlink(temp_file_path)

    except Exception as e:
        processing_time = round(time.time() - start_time, 2)
        print(f"Error processing audio: {str(e)}")

        return AudioProcessResponse(
            success=False,
            error=str(e)
        )


@app.post("/transcribe-file", response_model=AudioProcessResponse)
async def transcribe_audio_file(
    file: UploadFile = File(...),
    duration: Optional[int] = Form(0)
):
    """
    Transcribe audio file to text (multipart file upload)

    Args:
        file: Audio file uploaded via multipart/form-data
        duration: Recording duration in seconds

    Returns:
        AudioProcessResponse with transcript
    """
    start_time = time.time()
    request_id = datetime.now().strftime("%Y%m%d_%H%M%S_%f")[
        :-3]  # Include milliseconds

    try:
        print(f"📁 Received file: {file.filename}")
        print(f"📊 Content type: {file.content_type}")
        print(
            f"📊 File size: {file.size if hasattr(file, 'size') else 'unknown'} bytes")

        # Read the uploaded file
        audio_bytes = await file.read()
        print(f"📊 Read audio data: {len(audio_bytes)} bytes")

        # Check if the data looks like valid audio
        if len(audio_bytes) < 100:
            print(f"⚠️ Audio data seems too small: {len(audio_bytes)} bytes")
        else:
            print(
                f"✅ Audio data size looks reasonable: {len(audio_bytes)} bytes")

        # Determine file extension from content type or filename
        if file.content_type:
            file_extension = file.content_type.split('/')[-1].split(';')[0]
        elif file.filename:
            file_extension = file.filename.split('.')[-1]
        else:
            file_extension = "webm"

        # Save debug audio file
        save_debug_audio(audio_bytes, file_extension, request_id)

        # Save to temporary file for processing
        with tempfile.NamedTemporaryFile(
            suffix=f".{file_extension}",
            delete=False
        ) as temp_file:
            temp_file.write(audio_bytes)
            temp_file_path = temp_file.name
            print(f"📁 Saved audio to: {temp_file_path}")
            print(f"📊 File size: {len(audio_bytes)} bytes")
            print(f"📊 File extension: {file_extension}")

        # Check if file exists and has content
        if not os.path.exists(temp_file_path):
            raise HTTPException(
                status_code=400, detail="Failed to save audio file")

        file_size = os.path.getsize(temp_file_path)
        print(f"📊 Actual file size: {file_size} bytes")

        if file_size == 0:
            raise HTTPException(status_code=400, detail="Audio file is empty")

        try:
            # Transcribe audio
            print("Starting transcription...")
            print(f"📊 Audio file size: {len(audio_bytes)} bytes")
            print(f"📊 Audio format: {file_extension}")

            if not transcriber.is_ready():
                raise RuntimeError(
                    "Whisper model not loaded. Please restart the server.")

            transcript = await transcriber.transcribe(temp_file_path)

            if not transcript or transcript.strip() == "":
                raise HTTPException(
                    status_code=400,
                    detail="No speech detected in audio"
                )

            print(f"📝 Transcript: {transcript}")
            print(f"📊 Transcript length: {len(transcript)} characters")
            print(f"📊 Word count: {len(transcript.split())} words")

            # Calculate processing time
            processing_time = round(time.time() - start_time, 2)

            # Calculate word count
            word_count = len(transcript.split())

            # Generate summary if summarizer is available
            summary = None
            if _summarizer_loaded:
                try:
                    print("Generating summary...")
                    summary = summarizer.summarize(transcript)
                    print(f"✅ Summary generated: {len(summary)} characters")
                except Exception as e:
                    print(f"⚠️ Error generating summary: {e}")
                    summary = None

            # Save transcript locally
            transcript_id = save_transcript(
                transcript=transcript,
                duration=duration,
                processing_time=processing_time,
                word_count=word_count
            )

            return AudioProcessResponse(
                success=True,
                transcript_id=transcript_id,
                transcript=transcript,
                summary=summary
            )

        finally:
            # Clean up temporary file
            if os.path.exists(temp_file_path):
                os.unlink(temp_file_path)

    except Exception as e:
        processing_time = round(time.time() - start_time, 2)
        print(f"Error processing audio file: {str(e)}")

        return AudioProcessResponse(
            success=False,
            error=str(e)
        )


@app.get("/transcripts")
async def list_transcripts():
    """List all saved transcripts"""
    try:
        transcripts = []
        for transcript_file in TRANSCRIPTS_DIR.glob("*.json"):
            try:
                with open(transcript_file, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    transcripts.append({
                        "id": data["id"],
                        "timestamp": data["timestamp"],
                        "duration": data["duration"],
                        "word_count": data["word_count"],
                        "processing_time": data["processing_time"]
                    })
            except Exception as e:
                print(f"Error reading transcript file {transcript_file}: {e}")
                continue

        # Sort by timestamp (newest first)
        transcripts.sort(key=lambda x: x["timestamp"], reverse=True)

        return {
            "success": True,
            "transcripts": transcripts,
            "count": len(transcripts)
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }


@app.get("/transcripts/{transcript_id}")
async def get_transcript(transcript_id: str):
    """Get a specific transcript by ID"""
    try:
        transcript_file = TRANSCRIPTS_DIR / f"{transcript_id}.json"

        if not transcript_file.exists():
            raise HTTPException(
                status_code=404,
                detail=f"Transcript {transcript_id} not found"
            )

        with open(transcript_file, 'r', encoding='utf-8') as f:
            data = json.load(f)

        return {
            "success": True,
            "transcript": data
        }
    except HTTPException:
        raise
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }


@app.delete("/transcripts/{transcript_id}")
async def delete_transcript(transcript_id: str):
    """Delete a specific transcript by ID"""
    try:
        transcript_file = TRANSCRIPTS_DIR / f"{transcript_id}.json"

        if not transcript_file.exists():
            raise HTTPException(
                status_code=404,
                detail=f"Transcript {transcript_id} not found"
            )

        transcript_file.unlink()

        return {
            "success": True,
            "message": f"Transcript {transcript_id} deleted"
        }
    except HTTPException:
        raise
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }


@app.get("/debug/audio")
async def list_debug_audio():
    """List all debug audio files"""
    try:
        debug_files = []
        for debug_file in DEBUG_DIR.glob("debug_audio_*"):
            try:
                stat = debug_file.stat()
                debug_files.append({
                    "filename": debug_file.name,
                    "size": stat.st_size,
                    "modified": datetime.fromtimestamp(stat.st_mtime).isoformat()
                })
            except Exception as e:
                print(f"Error reading debug file {debug_file}: {e}")
                continue

        # Sort by modification time (newest first)
        debug_files.sort(key=lambda x: x["modified"], reverse=True)

        return {
            "success": True,
            "debug_files": debug_files,
            "count": len(debug_files)
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }


@app.get("/model/status")
async def get_model_status():
    """Get status of loaded model"""
    return {
        "whisper": {
            "ready": transcriber.is_ready(),
            "model_name": transcriber.model_name,
            "device": transcriber.device
        }
    }


@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    """Global exception handler"""
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": "Internal server error",
            "detail": str(exc)
        }
    )


if __name__ == "__main__":
    # Create models directory if it doesn't exist
    models_dir = Path("models")
    models_dir.mkdir(exist_ok=True)

    print("Starting LibreMeet Backend Server...")
    print("Server starting on http://localhost:8000")

    uvicorn.run(
        "app:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
