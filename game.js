const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";
const TRANSFORMERS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2";

const modelStatus = document.querySelector("#model-status");
const modelIndicator = document.querySelector(".model-indicator");
const modelMessage = document.querySelector("#model-message");
const playerMessage = document.querySelector("#player-message");
const messageInput = document.querySelector("#message-input");
const messageForm = document.querySelector("#message-form");
const sendButton = document.querySelector("#send-button");
const loadModelButton = document.querySelector("#load-model-button");
const formHint = document.querySelector("#form-hint");
const micButton = document.querySelector("#mic-button");
const micLabel = document.querySelector("#mic-label");
const speakReplies = document.querySelector("#speak-replies");
const voiceState = document.querySelector("#voice-state");
const voiceCanvas = document.querySelector("#voice-visualizer");
const characterStage = document.querySelector(".character-stage");
const playerActor = document.querySelector("#player-actor");
const modelActor = document.querySelector("#model-actor");
const canvasContext = voiceCanvas.getContext("2d");

let generator;
let generatorPromise;
let conversationHistory = [];
let isGenerating = false;
let isListening = false;
let isModelSpeaking = false;
let recognition;
let finalTranscript = "";
let speechError = "";
let audioContext;
let analyser;
let microphoneStream;
let animationFrame;

function setModelStatus(message, state) {
    modelStatus.textContent = message;
    modelIndicator.classList.remove("is-ready", "is-loading");
    if (state) modelIndicator.classList.add(state);
}

function setVoiceState(message) {
    voiceState.textContent = message;
}

async function loadGenerator() {
    if (generator) return generator;
    if (generatorPromise) return generatorPromise;

    setModelStatus("Loading the AI model...", "is-loading");
    formHint.textContent = "The model is downloaded from Hugging Face the first time and cached by your browser.";
    loadModelButton.disabled = true;

    generatorPromise = (async function () {
        const { pipeline } = await import(TRANSFORMERS_URL);
        const device = navigator.gpu ? "webgpu" : "wasm";
        const options = {
            dtype: "q4",
            device,
            progress_callback(progress) {
                if (progress && progress.status === "progress" && Number.isFinite(progress.progress)) {
                    setModelStatus(`Downloading model... ${Math.round(progress.progress)}%`, "is-loading");
                }
            }
        };

        try {
            return await pipeline("text-generation", MODEL_ID, options);
        } catch (error) {
            if (device !== "webgpu") throw error;

            setModelStatus("GPU unavailable; switching to CPU...", "is-loading");
            return pipeline("text-generation", MODEL_ID, { ...options, device: "wasm" });
        }
    })();

    try {
        generator = await generatorPromise;
        setModelStatus("AI model is ready", "is-ready");
        formHint.textContent = "Your messages are sent to the model running in this browser.";
        loadModelButton.textContent = "AI model ready";
        return generator;
    } catch (error) {
        generatorPromise = undefined;
        loadModelButton.disabled = false;
        setModelStatus("Couldn't load the AI model");
        formHint.textContent = "Check your internet connection and try preparing the model again.";
        console.error("Could not load the Transformers.js text-generation model.", error);
        throw error;
    }
}

function getAssistantReply(result) {
    const generatedText = result && result[0] && result[0].generated_text;
    if (Array.isArray(generatedText)) {
        for (let index = generatedText.length - 1; index >= 0; index -= 1) {
            const message = generatedText[index];
            if (message.role === "assistant" && typeof message.content === "string") {
                return message.content.trim();
            }
        }
    }
    if (typeof generatedText === "string") return generatedText.trim();
    throw new Error("The text-generation model returned no assistant message.");
}

function speakReply(text) {
    if (!speakReplies.checked || !("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.96;
    utterance.onstart = function () {
        isModelSpeaking = true;
        modelActor.classList.add("is-speaking");
        characterStage.classList.add("is-speaking");
        setVoiceState("Nova is speaking");
    };
    utterance.onend = function () {
        isModelSpeaking = false;
        modelActor.classList.remove("is-speaking");
        characterStage.classList.remove("is-speaking");
        setVoiceState("Ready when you are");
    };
    utterance.onerror = function (event) {
        isModelSpeaking = false;
        modelActor.classList.remove("is-speaking");
        characterStage.classList.remove("is-speaking");
        setVoiceState("Reply is shown above");
        if (event.error !== "canceled" && event.error !== "interrupted") {
            formHint.textContent = "Your reply is ready, but speech playback failed in this browser.";
        }
    };
    window.speechSynthesis.speak(utterance);
}

async function sendMessage(rawMessage) {
    const message = rawMessage.trim();
    if (!message || isGenerating) return;

    isGenerating = true;
    sendButton.disabled = true;
    messageInput.disabled = true;
    playerMessage.textContent = message;
    modelMessage.textContent = "Thinking of a reply...";
    setVoiceState("Nova is thinking");

    try {
        const textGenerator = await loadGenerator();
        const messages = [
            {
                role: "system",
                content: "You are Nova, a friendly character in a video game. Reply naturally and warmly in one or two short sentences. Stay in character, ask a simple follow-up when helpful, and do not claim to take actions outside this conversation."
            },
            ...conversationHistory.slice(-6),
            { role: "user", content: message }
        ];
        const result = await textGenerator(messages, {
            max_new_tokens: 96,
            do_sample: true,
            temperature: 0.7,
            repetition_penalty: 1.12
        });
        const reply = getAssistantReply(result);
        if (!reply) throw new Error("The text-generation model returned an empty reply.");

        modelMessage.textContent = reply;
        conversationHistory = [
            ...conversationHistory,
            { role: "user", content: message },
            { role: "assistant", content: reply }
        ].slice(-8);
        setVoiceState("Ready when you are");
        speakReply(reply);
        messageInput.value = "";
    } catch (error) {
        modelMessage.textContent = "I couldn't make a reply just now. Please try again.";
        setVoiceState("Ready when you are");
        console.error("Could not generate an AI reply.", error);
    } finally {
        isGenerating = false;
        sendButton.disabled = false;
        messageInput.disabled = false;
        messageInput.focus();
    }
}

function stopVoiceVisualizer() {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = undefined;

    if (microphoneStream) {
        microphoneStream.getTracks().forEach((track) => track.stop());
        microphoneStream = undefined;
    }
    if (audioContext) {
        audioContext.close();
        audioContext = undefined;
    }
    analyser = undefined;
}

async function startVoiceVisualizer() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!isListening) {
            stream.getTracks().forEach((track) => track.stop());
            return;
        }
        microphoneStream = stream;
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw new Error("Web Audio is not supported in this browser.");
        audioContext = new AudioContext();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 128;
        audioContext.createMediaStreamSource(stream).connect(analyser);
    } catch (error) {
        if (isListening) {
            console.warn("Microphone waveform is unavailable.", error);
            setVoiceState("Listening (waveform unavailable)");
        }
    }
}

function drawVoiceVisualizer() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(voiceCanvas.clientWidth * pixelRatio));
    const height = Math.max(1, Math.round(voiceCanvas.clientHeight * pixelRatio));
    if (voiceCanvas.width !== width || voiceCanvas.height !== height) {
        voiceCanvas.width = width;
        voiceCanvas.height = height;
    }

    canvasContext.clearRect(0, 0, width, height);
    const barCount = 32;
    const gap = Math.max(2, width * 0.012);
    const barWidth = (width - gap * (barCount - 1)) / barCount;
    const frequencyData = analyser ? new Uint8Array(analyser.frequencyBinCount) : undefined;
    if (analyser && frequencyData) analyser.getByteFrequencyData(frequencyData);

    for (let index = 0; index < barCount; index += 1) {
        let level = 0;
        if (frequencyData) {
            const bin = Math.floor(index * frequencyData.length / barCount);
            level = frequencyData[bin] / 255;
        } else if (isListening || isModelSpeaking) {
            level = 0.12 + Math.abs(Math.sin(performance.now() / 155 + index * 0.62)) * 0.5;
        }
        const barHeight = Math.max(3 * pixelRatio, level * height * 0.86);
        const x = index * (barWidth + gap);
        const y = (height - barHeight) / 2;
        canvasContext.fillStyle = isModelSpeaking ? "#5965d9" : "#168bd1";
        canvasContext.beginPath();
        canvasContext.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        canvasContext.fill();
    }
    animationFrame = requestAnimationFrame(drawVoiceVisualizer);
}

function finishListening() {
    isListening = false;
    micButton.setAttribute("aria-pressed", "false");
    micLabel.textContent = "Speak";
    playerActor.classList.remove("is-listening");
    characterStage.classList.remove("is-listening");
    stopVoiceVisualizer();

    const message = finalTranscript.trim();
    if (message) {
        messageInput.value = message.slice(0, 500);
        void sendMessage(messageInput.value);
    } else {
        setVoiceState("Ready when you are");
        if (speechError) {
            setModelStatus(speechError);
        } else {
            setModelStatus("I didn't catch that. Try again or type your message.");
        }
    }
}

function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        setModelStatus("Voice input isn't supported here. Type your message instead.");
        return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    finalTranscript = "";
    speechError = "";
    isListening = true;
    micButton.setAttribute("aria-pressed", "true");
    micLabel.textContent = "Stop listening";
    playerActor.classList.add("is-listening");
    characterStage.classList.add("is-listening");
    setModelStatus("Listening for your voice...");
    setVoiceState("Speak now");

    recognition.onresult = function (event) {
        let interimTranscript = "";
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
            const transcript = event.results[index][0].transcript;
            if (event.results[index].isFinal) {
                finalTranscript += `${transcript} `;
            } else {
                interimTranscript += transcript;
            }
        }
        const transcript = `${finalTranscript}${interimTranscript}`.trim();
        playerMessage.textContent = transcript || "Listening...";
        setVoiceState("Listening to your words");
    };

    recognition.onerror = function (event) {
        if (event.error === "aborted") return;
        const errors = {
            "not-allowed": "Microphone permission was denied. Allow access in your browser settings.",
            "no-speech": "No speech detected. Try again or type your message.",
            "network": "The browser speech-recognition service is unavailable. Try typing instead.",
            "audio-capture": "No microphone was found. Connect one or type your message."
        };
        speechError = errors[event.error] || "Voice input failed. Try again or type your message.";
    };

    recognition.onend = finishListening;

    try {
        recognition.start();
        void startVoiceVisualizer();
    } catch (error) {
        isListening = false;
        micButton.setAttribute("aria-pressed", "false");
        micLabel.textContent = "Speak";
        playerActor.classList.remove("is-listening");
        characterStage.classList.remove("is-listening");
        setModelStatus("Couldn't start voice input. Try again or type your message.");
        console.error("Could not start browser speech recognition.", error);
    }
}

messageForm.addEventListener("submit", function (event) {
    event.preventDefault();
    void sendMessage(messageInput.value);
});

micButton.addEventListener("click", function () {
    if (isListening) {
        recognition.stop();
    } else {
        startListening();
    }
});

loadModelButton.addEventListener("click", function () {
    void loadGenerator().catch(function (error) {
        console.error("Preparing the AI model failed; see the status message above.", error);
    });
});

drawVoiceVisualizer();
