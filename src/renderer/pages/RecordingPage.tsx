import React, { useRef, useState, useEffect } from 'react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { ArrowLeft, Video, Square, Circle } from 'lucide-react';
import { api } from '../lib/api';

interface RecordingPageProps {
  onBack: () => void;
}

export default function RecordingPage({ onBack }: RecordingPageProps) {
  const [recording, setRecording] = useState(false);
  const [label, setLabel] = useState('');
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [replayId, setReplayId] = useState<number | null>(null);
  const [events, setEvents] = useState<Array<{ timestamp: number; labels: string[]; data: any }>>([]);
  const [eventLabels, setEventLabels] = useState('');
  const [eventData, setEventData] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    if (!label.trim()) {
      alert('Please enter a label for this replay');
      return;
    }

    try {
      // Request media access
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      setMediaStream(stream);

      // Setup video preview
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }

      // Setup WebSocket connection
      const websocket = new WebSocket(api.getWebSocketUrl());

      websocket.onopen = () => {
        // Send start message
        websocket.send(JSON.stringify({
          type: 'start',
          label: label.trim(),
        }));
      };

      websocket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === 'started') {
          setReplayId(message.replayId);
        }
      };

      websocket.onerror = (error) => {
        console.error('WebSocket error:', error);
        alert('Failed to connect to recording server');
      };

      setWs(websocket);

      // Setup MediaRecorder
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp9,opus',
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);

          // Send chunk via WebSocket
          if (websocket.readyState === WebSocket.OPEN) {
            const reader = new FileReader();
            reader.onloadend = () => {
              const base64Data = reader.result?.toString().split(',')[1];
              websocket.send(JSON.stringify({
                type: 'video-chunk',
                chunk: base64Data,
              }));
            };
            reader.readAsDataURL(event.data);
          }
        }
      };

      mediaRecorder.onstop = () => {
        // Send stop message
        if (websocket.readyState === WebSocket.OPEN) {
          websocket.send(JSON.stringify({ type: 'stop' }));
          websocket.close();
        }
      };

      mediaRecorder.start(100); // Collect data every 100ms
      mediaRecorderRef.current = mediaRecorder;
      setRecording(true);
    } catch (error) {
      console.error('Failed to start recording:', error);
      alert('Failed to start recording. Please check permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
    }

    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      setMediaStream(null);
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setRecording(false);
    setWs(null);
    setReplayId(null);
    chunksRef.current = [];
    setEvents([]);
  };

  const logEvent = () => {
    if (!ws || ws.readyState !== WebSocket.OPEN || !replayId) {
      alert('Recording not started or connection lost');
      return;
    }

    const labels = eventLabels.split(',').map(l => l.trim()).filter(Boolean);
    if (labels.length === 0) {
      alert('Please enter at least one label');
      return;
    }

    try {
      const data = eventData.trim() || '{}';
      const parsedData = JSON.parse(data);

      const timestamp = Date.now();
      ws.send(JSON.stringify({
        type: 'event',
        labels,
        data: parsedData,
      }));

      setEvents([...events, {
        timestamp,
        labels,
        data: parsedData,
      }]);

      // Clear input
      setEventData('');
    } catch (error) {
      alert('Invalid JSON data');
    }
  };

  useEffect(() => {
    return () => {
      if (recording) {
        stopRecording();
      }
    };
  }, []);

  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
          <div>
            <h1 className="text-3xl font-bold">Record New Replay</h1>
            <p className="text-muted-foreground">Capture video and events in real-time</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Video Preview */}
          <Card>
            <CardHeader>
              <CardTitle>Video Preview</CardTitle>
              <CardDescription>
                {recording ? 'Recording in progress...' : 'Click Start to begin recording'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="aspect-video bg-black rounded-lg overflow-hidden relative">
                <video
                  ref={videoRef}
                  className="w-full h-full object-contain"
                  autoPlay
                  muted
                />
                {recording && (
                  <div className="absolute top-2 right-2 flex items-center gap-2 bg-red-600 text-white px-3 py-1 rounded">
                    <Circle className="h-3 w-3 fill-white" />
                    <span className="text-sm font-medium">REC</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Controls */}
          <Card>
            <CardHeader>
              <CardTitle>Recording Controls</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-2 block">
                  Replay Label *
                </label>
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Enter replay label..."
                  disabled={recording}
                />
              </div>

              {!recording ? (
                <Button onClick={startRecording} className="w-full" size="lg">
                  <Video className="mr-2 h-4 w-4" />
                  Start Recording
                </Button>
              ) : (
                <Button onClick={stopRecording} variant="destructive" className="w-full" size="lg">
                  <Square className="mr-2 h-4 w-4" />
                  Stop Recording
                </Button>
              )}

              {recording && replayId && (
                <div className="border-t pt-4 space-y-4">
                  <div>
                    <label className="text-sm font-medium mb-2 block">
                      Event Labels (comma-separated) *
                    </label>
                    <Input
                      value={eventLabels}
                      onChange={(e) => setEventLabels(e.target.value)}
                      placeholder="e.g., goal, player-action, highlight"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium mb-2 block">
                      Event Data (JSON)
                    </label>
                    <textarea
                      value={eventData}
                      onChange={(e) => setEventData(e.target.value)}
                      placeholder='{"key": "value"}'
                      className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>

                  <Button onClick={logEvent} className="w-full">
                    Log Event
                  </Button>
                </div>
              )}

              {events.length > 0 && (
                <div className="border-t pt-4">
                  <h3 className="text-sm font-medium mb-2">
                    Logged Events ({events.length})
                  </h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {events.map((event, idx) => (
                      <div key={idx} className="text-xs bg-muted p-2 rounded">
                        <div className="font-medium">{event.labels.join(', ')}</div>
                        <div className="text-muted-foreground truncate">
                          {JSON.stringify(event.data)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

