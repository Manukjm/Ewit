import React, { useState, useEffect, useRef } from 'react';
import './App.css';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// MediaPipe Hands import via CDN will be loaded dynamically
const MEDIAPIPE_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/hands.js';

function App() {
  const [isGestureActive, setIsGestureActive] = useState(false);
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [currentGesture, setCurrentGesture] = useState('');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [virtualDesktop, setVirtualDesktop] = useState({
    cursor: { x: 50, y: 50 },
    openApps: [],
    activeApp: null
  });
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId] = useState(`session_${Date.now()}`);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const recognitionRef = useRef(null);
  const handsRef = useRef(null);

  // Virtual Desktop Applications
  const virtualApps = [
    { id: 'calculator', name: 'Calculator', icon: '🧮', color: 'bg-blue-500' },
    { id: 'media', name: 'Media Player', icon: '🎵', color: 'bg-purple-500' },
    { id: 'files', name: 'File Manager', icon: '📁', color: 'bg-green-500' },
    { id: 'browser', name: 'Web Browser', icon: '🌐', color: 'bg-orange-500' }
  ];

  // Load MediaPipe and setup gesture recognition
  useEffect(() => {
    loadMediaPipe();
    setupVoiceRecognition();
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  const loadMediaPipe = async () => {
    try {
      // Dynamically load MediaPipe script
      if (!window.Hands) {
        const script = document.createElement('script');
        script.src = MEDIAPIPE_CDN;
        script.onload = () => initializeHandTracking();
        document.head.appendChild(script);
      } else {
        initializeHandTracking();
      }
    } catch (error) {
      console.error('Failed to load MediaPipe:', error);
    }
  };

  const initializeHandTracking = () => {
    if (!window.Hands) {
      console.error('MediaPipe Hands not loaded');
      return;
    }

    const hands = new window.Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1646424915/${file}`
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });

    hands.onResults(onHandResults);
    handsRef.current = hands;
  };

  const onHandResults = (results) => {
    if (!canvasRef.current || !results.multiHandLandmarks) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw hand landmarks
    if (results.multiHandLandmarks.length > 0) {
      const landmarks = results.multiHandLandmarks[0];
      
      // Draw connections and landmarks
      drawHandLandmarks(ctx, landmarks);
      
      // Detect gesture
      const gesture = detectGesture(landmarks);
      if (gesture !== currentGesture) {
        setCurrentGesture(gesture);
        handleGestureAction(gesture, landmarks);
      }
    }
  };

  const drawHandLandmarks = (ctx, landmarks) => {
    // Draw hand landmarks
    ctx.fillStyle = '#00ff00';
    ctx.strokeStyle = '#00ff00';
    ctx.lineWidth = 2;

    landmarks.forEach((landmark, index) => {
      const x = landmark.x * canvasRef.current.width;
      const y = landmark.y * canvasRef.current.height;
      
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, 2 * Math.PI);
      ctx.fill();
      
      // Draw finger tip numbers
      if ([4, 8, 12, 16, 20].includes(index)) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '12px Arial';
        ctx.fillText(index.toString(), x + 5, y - 5);
        ctx.fillStyle = '#00ff00';
      }
    });

    // Draw hand connections
    const connections = [
      [0, 1], [1, 2], [2, 3], [3, 4], // Thumb
      [0, 5], [5, 6], [6, 7], [7, 8], // Index
      [5, 9], [9, 10], [10, 11], [11, 12], // Middle
      [9, 13], [13, 14], [14, 15], [15, 16], // Ring
      [13, 17], [17, 18], [18, 19], [19, 20], // Pinky
      [0, 17] // Palm
    ];

    connections.forEach(([start, end]) => {
      const startPoint = landmarks[start];
      const endPoint = landmarks[end];
      
      ctx.beginPath();
      ctx.moveTo(startPoint.x * canvasRef.current.width, startPoint.y * canvasRef.current.height);
      ctx.lineTo(endPoint.x * canvasRef.current.width, endPoint.y * canvasRef.current.height);
      ctx.stroke();
    });
  };

  const detectGesture = (landmarks) => {
    // Simple gesture detection based on finger positions
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const middleTip = landmarks[12];
    const ringTip = landmarks[16];
    const pinkyTip = landmarks[20];
    
    const indexPip = landmarks[6];
    const middlePip = landmarks[10];
    const ringPip = landmarks[14];
    const pinkyPip = landmarks[18];

    // Pointing gesture (index finger extended)
    if (indexTip.y < indexPip.y && 
        middleTip.y > middlePip.y && 
        ringTip.y > ringPip.y && 
        pinkyTip.y > pinkyPip.y) {
      return 'pointing';
    }

    // Peace/Victory sign (index and middle fingers extended)
    if (indexTip.y < indexPip.y && 
        middleTip.y < middlePip.y && 
        ringTip.y > ringPip.y && 
        pinkyTip.y > pinkyPip.y) {
      return 'peace';
    }

    // Thumbs up
    if (thumbTip.x > landmarks[3].x && 
        indexTip.y > indexPip.y && 
        middleTip.y > middlePip.y) {
      return 'thumbs_up';
    }

    // Fist (all fingers closed)
    if (indexTip.y > indexPip.y && 
        middleTip.y > middlePip.y && 
        ringTip.y > ringPip.y && 
        pinkyTip.y > pinkyPip.y) {
      return 'fist';
    }

    // Open hand (all fingers extended)
    if (indexTip.y < indexPip.y && 
        middleTip.y < middlePip.y && 
        ringTip.y < ringPip.y && 
        pinkyTip.y < pinkyPip.y) {
      return 'open_hand';
    }

    return 'unknown';
  };

  const handleGestureAction = async (gesture, landmarks) => {
    const indexTip = landmarks[8];
    const cursorX = indexTip.x * 100;
    const cursorY = indexTip.y * 100;

    // Update virtual cursor position
    setVirtualDesktop(prev => ({
      ...prev,
      cursor: { x: cursorX, y: cursorY }
    }));

    // Log gesture to backend
    try {
      await fetch(`${API}/gesture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gesture_type: gesture,
          confidence: 0.8,
          coordinates: { x: cursorX, y: cursorY }
        })
      });

      // Execute virtual actions based on gesture
      if (gesture === 'pointing') {
        await executeVirtualAction('navigate', { x: cursorX, y: cursorY });
      } else if (gesture === 'fist') {
        await executeVirtualAction('click', { x: cursorX, y: cursorY });
      } else if (gesture === 'open_hand') {
        await executeVirtualAction('open_app', { app_name: 'desktop' });
      }

    } catch (error) {
      console.error('Gesture handling error:', error);
    }
  };

  const setupVoiceRecognition = () => {
    if ('webkitSpeechRecognition' in window) {
      const recognition = new window.webkitSpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setVoiceTranscript(transcript);

        if (event.results[event.results.length - 1].isFinal) {
          handleVoiceCommand(transcript);
        }
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsVoiceActive(false);
      };

      recognitionRef.current = recognition;
    }
  };

  const handleVoiceCommand = async (command) => {
    if (!command.trim()) return;

    setIsLoading(true);
    try {
      const response = await fetch(`${API}/voice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: command,
          session_id: sessionId
        })
      });

      const result = await response.json();
      if (result.response) {
        setAiResponse(result.response);
        
        // Execute commands based on AI response
        if (command.toLowerCase().includes('open')) {
          const appName = extractAppName(command);
          if (appName) {
            openVirtualApp(appName);
          }
        }
      }
    } catch (error) {
      console.error('Voice command error:', error);
      setAiResponse('Sorry, I could not process that command.');
    } finally {
      setIsLoading(false);
    }
  };

  const extractAppName = (command) => {
    const lowerCommand = command.toLowerCase();
    if (lowerCommand.includes('calculator')) return 'calculator';
    if (lowerCommand.includes('media') || lowerCommand.includes('music')) return 'media';
    if (lowerCommand.includes('file')) return 'files';
    if (lowerCommand.includes('browser')) return 'browser';
    return null;
  };

  const executeVirtualAction = async (actionType, parameters) => {
    try {
      await fetch(`${API}/virtual-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action_type: actionType,
          source: 'gesture',
          parameters: parameters
        })
      });
    } catch (error) {
      console.error('Virtual action error:', error);
    }
  };

  const startGestureTracking = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play();
          setIsGestureActive(true);
          
          // Start MediaPipe processing
          if (handsRef.current) {
            const camera = new window.Camera(videoRef.current, {
              onFrame: async () => {
                await handsRef.current.send({ image: videoRef.current });
              },
              width: 640,
              height: 480
            });
            camera.start();
          }
        };
      }
    } catch (error) {
      console.error('Camera access error:', error);
    }
  };

  const stopGestureTracking = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsGestureActive(false);
  };

  const toggleVoiceRecognition = () => {
    if (isVoiceActive) {
      recognitionRef.current?.stop();
      setIsVoiceActive(false);
    } else {
      recognitionRef.current?.start();
      setIsVoiceActive(true);
    }
  };

  const openVirtualApp = (appId) => {
    const app = virtualApps.find(a => a.id === appId);
    if (app && !virtualDesktop.openApps.find(a => a.id === appId)) {
      setVirtualDesktop(prev => ({
        ...prev,
        openApps: [...prev.openApps, { ...app, x: 100, y: 100 }],
        activeApp: app.id
      }));
    }
  };

  const closeVirtualApp = (appId) => {
    setVirtualDesktop(prev => ({
      ...prev,
      openApps: prev.openApps.filter(app => app.id !== appId),
      activeApp: prev.activeApp === appId ? null : prev.activeApp
    }));
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      {/* Header */}
      <div className="bg-black/30 backdrop-blur-sm border-b border-purple-500/30">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-bold bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
              🤖 Virtual Computer Control
            </h1>
            <div className="flex space-x-4">
              <button
                onClick={isGestureActive ? stopGestureTracking : startGestureTracking}
                className={`px-6 py-2 rounded-lg font-semibold transition-all ${
                  isGestureActive 
                    ? 'bg-red-600 hover:bg-red-700 text-white' 
                    : 'bg-green-600 hover:bg-green-700 text-white'
                }`}
              >
                {isGestureActive ? '✋ Stop Gestures' : '👋 Start Gestures'}
              </button>
              <button
                onClick={toggleVoiceRecognition}
                className={`px-6 py-2 rounded-lg font-semibold transition-all ${
                  isVoiceActive 
                    ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse' 
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {isVoiceActive ? '🔴 Stop Voice' : '🎤 Start Voice'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Hand Gesture Panel */}
          <div className="bg-black/20 backdrop-blur-sm rounded-xl border border-purple-500/30 p-6">
            <h2 className="text-xl font-bold text-white mb-4 flex items-center">
              <span className="mr-2">👋</span> Hand Tracking
            </h2>
            
            <div className="relative">
              <video
                ref={videoRef}
                className="w-full rounded-lg bg-black/50"
                style={{ display: isGestureActive ? 'block' : 'none' }}
                autoPlay
                muted
              />
              <canvas
                ref={canvasRef}
                className="absolute top-0 left-0 w-full h-full rounded-lg"
                width={640}
                height={480}
                style={{ display: isGestureActive ? 'block' : 'none' }}
              />
              {!isGestureActive && (
                <div className="aspect-video bg-gray-800 rounded-lg flex items-center justify-center">
                  <p className="text-gray-400">Click "Start Gestures" to begin hand tracking</p>
                </div>
              )}
            </div>

            {currentGesture && (
              <div className="mt-4 p-4 bg-green-600/20 border border-green-500/50 rounded-lg">
                <p className="text-green-300 font-semibold">
                  Detected: <span className="text-green-200">{currentGesture.replace('_', ' ').toUpperCase()}</span>
                </p>
              </div>
            )}

            <div className="mt-4 text-sm text-gray-300">
              <p>🫵 <strong>Pointing:</strong> Navigate cursor</p>
              <p>✌️ <strong>Peace:</strong> Select mode</p>
              <p>👍 <strong>Thumbs Up:</strong> Confirm action</p>
              <p>✊ <strong>Fist:</strong> Click/Select</p>
              <p>🖐️ <strong>Open Hand:</strong> Show desktop</p>
            </div>
          </div>

          {/* Virtual Desktop */}
          <div className="bg-black/20 backdrop-blur-sm rounded-xl border border-purple-500/30 p-6">
            <h2 className="text-xl font-bold text-white mb-4 flex items-center">
              <span className="mr-2">🖥️</span> Virtual Desktop
            </h2>

            <div className="relative h-96 bg-gradient-to-b from-blue-900/50 to-purple-900/50 rounded-lg border border-cyan-500/30 overflow-hidden">
              {/* Desktop Icons */}
              <div className="absolute top-4 left-4 grid grid-cols-2 gap-4">
                {virtualApps.map(app => (
                  <button
                    key={app.id}
                    onClick={() => openVirtualApp(app.id)}
                    className="flex flex-col items-center p-3 rounded-lg hover:bg-white/10 transition-all"
                  >
                    <div className={`text-2xl p-2 rounded-lg ${app.color}/30 border ${app.color.replace('bg-', 'border-')}/50`}>
                      {app.icon}
                    </div>
                    <span className="text-xs text-white mt-1">{app.name}</span>
                  </button>
                ))}
              </div>

              {/* Virtual Cursor */}
              <div
                className="absolute w-4 h-4 bg-red-500 rounded-full border-2 border-white transition-all duration-100 z-10"
                style={{
                  left: `${virtualDesktop.cursor.x}%`,
                  top: `${virtualDesktop.cursor.y}%`,
                  transform: 'translate(-50%, -50%)'
                }}
              />

              {/* Open Applications */}
              {virtualDesktop.openApps.map(app => (
                <div
                  key={app.id}
                  className="absolute bg-black/70 backdrop-blur-sm rounded-lg border border-white/30 p-4 min-w-48"
                  style={{ left: app.x, top: app.y }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-white font-semibold flex items-center">
                      {app.icon} {app.name}
                    </span>
                    <button
                      onClick={() => closeVirtualApp(app.id)}
                      className="text-red-400 hover:text-red-300"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="text-gray-300 text-sm">
                    {app.id === 'calculator' && '7 8 9 +\n4 5 6 -\n1 2 3 *\n0 . = /'}
                    {app.id === 'media' && '🎵 Now Playing: Virtual Track'}
                    {app.id === 'files' && '📁 Documents\n📁 Downloads\n📁 Desktop'}
                    {app.id === 'browser' && '🌐 Virtual Browser\n🔗 https://virtual.com'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Voice Assistant Panel */}
          <div className="bg-black/20 backdrop-blur-sm rounded-xl border border-purple-500/30 p-6">
            <h2 className="text-xl font-bold text-white mb-4 flex items-center">
              <span className="mr-2">🎤</span> Voice Assistant
            </h2>

            {isVoiceActive && (
              <div className="mb-4 p-4 bg-blue-600/20 border border-blue-500/50 rounded-lg">
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                  <span className="text-blue-300">Listening...</span>
                </div>
                {voiceTranscript && (
                  <p className="text-white mt-2 italic">"{voiceTranscript}"</p>
                )}
              </div>
            )}

            {isLoading && (
              <div className="mb-4 p-4 bg-yellow-600/20 border border-yellow-500/50 rounded-lg">
                <div className="flex items-center space-x-2">
                  <div className="animate-spin w-4 h-4 border-2 border-yellow-400 border-t-transparent rounded-full"></div>
                  <span className="text-yellow-300">Processing with Gemini AI...</span>
                </div>
              </div>
            )}

            {aiResponse && (
              <div className="mb-4 p-4 bg-green-600/20 border border-green-500/50 rounded-lg">
                <p className="text-green-300 font-semibold">AI Response:</p>
                <p className="text-white mt-1">{aiResponse}</p>
              </div>
            )}

            <div className="text-sm text-gray-300">
              <p className="mb-2"><strong>Voice Commands:</strong></p>
              <p>• "Open calculator" - Launch calculator app</p>
              <p>• "Play music" - Start media player</p>
              <p>• "Show desktop" - Display desktop view</p>
              <p>• "Close application" - Close active app</p>
              <p>• "Take screenshot" - Capture screen</p>
              <p>• "Navigate to..." - Move cursor</p>
            </div>
          </div>
        </div>

        {/* Status Bar */}
        <div className="mt-8 bg-black/30 backdrop-blur-sm rounded-xl border border-purple-500/30 p-4">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center space-x-6">
              <span className="text-gray-300">
                Status: <span className="text-green-400">
                  {isGestureActive || isVoiceActive ? 'Active' : 'Ready'}
                </span>
              </span>
              <span className="text-gray-300">
                Session: <span className="text-blue-400">{sessionId.slice(-8)}</span>
              </span>
              <span className="text-gray-300">
                Apps Open: <span className="text-purple-400">{virtualDesktop.openApps.length}</span>
              </span>
            </div>
            <div className="text-gray-400">
              🤖 Powered by MediaPipe + Gemini AI
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;