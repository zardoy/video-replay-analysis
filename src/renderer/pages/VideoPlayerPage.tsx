import React, { useEffect, useRef, useState, useCallback } from 'react';
import { api, ReplayWithEvents, Event } from '../lib/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { ArrowLeft, Play, Pause, ChevronLeft, ChevronRight, Info, SkipBack, PlayCircle } from 'lucide-react';

interface VideoPlayerPageProps {
  replayId: number;
  onBack: () => void;
}

export default function VideoPlayerPage({ replayId, onBack }: VideoPlayerPageProps) {
  const [replay, setReplay] = useState<ReplayWithEvents | null>(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [searchLabel, setSearchLabel] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [replayMarker, setReplayMarker] = useState<number | null>(null);
  const [markerHoldTimeout, setMarkerHoldTimeout] = useState<NodeJS.Timeout | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const filteredEvents = replay?.events.filter(e =>
    !searchLabel || e.labels.some(l => l.toLowerCase().includes(searchLabel.toLowerCase()))
  ) || [];

  useEffect(() => {
    loadReplay();
  }, [replayId]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime);
    };

    const handleLoadedMetadata = () => {
      setDuration(video.duration);
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('loadedmetadata', handleLoadedMetadata);

    return () => {
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
    };
  }, [replay]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          seekFrame(-1);
          break;
        case 'ArrowRight':
          e.preventDefault();
          seekFrame(1);
          break;
        case 'm':
          e.preventDefault();
          setReplayMarker(currentTime);
          break;
        case 'r':
          if (e.repeat && replayMarker !== null) {
            if (!markerHoldTimeout) {
              const timeout = setTimeout(() => {
                setPlaying(false);
                if (videoRef.current && replayMarker !== null) {
                  videoRef.current.currentTime = replayMarker;
                }
              }, 500);
              setMarkerHoldTimeout(timeout);
            }
          } else if (replayMarker !== null) {
            if (videoRef.current) {
              videoRef.current.currentTime = replayMarker;
            }
          }
          break;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'r' && markerHoldTimeout) {
        clearTimeout(markerHoldTimeout);
        setMarkerHoldTimeout(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      if (markerHoldTimeout) {
        clearTimeout(markerHoldTimeout);
      }
    };
  }, [currentTime, replayMarker, markerHoldTimeout]);

  const loadReplay = async () => {
    try {
      const data = await api.getReplay(replayId);
      setReplay(data);

      // Load video after replay data is loaded
      setTimeout(() => {
        if (videoRef.current && data.video_path) {
          videoRef.current.src = api.getVideoUrl(data.video_path);
        }
      }, 100);
    } catch (error) {
      console.error('Failed to load replay:', error);
    } finally {
      setLoading(false);
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;

    if (playing) {
      video.pause();
    } else {
      video.play();
    }
    setPlaying(!playing);
  };

  const seekFrame = (direction: number) => {
    const video = videoRef.current;
    if (!video) return;

    const frameTime = 1 / 60; // 60fps
    video.currentTime = Math.max(0, Math.min(duration, video.currentTime + (frameTime * direction)));
    setPlaying(false);
    video.pause();
  };

  const seekToEvent = (event: Event, playAfter: boolean = false) => {
    const video = videoRef.current;
    if (!video) return;

    if (playAfter) {
      video.currentTime = Math.max(0, event.timestamp - 1);
      video.play();
      setPlaying(true);
    } else {
      video.currentTime = event.timestamp;
      video.pause();
      setPlaying(false);
    }
  };

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const timeline = timelineRef.current;
    if (!timeline || !duration) return;

    const rect = timeline.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = x / rect.width;
    const newTime = percentage * duration;

    if (videoRef.current) {
      videoRef.current.currentTime = newTime;
      setCurrentTime(newTime);
    }
  };

  const getEventPosition = (timestamp: number) => {
    if (!duration) return 0;
    return (timestamp / duration) * 100;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background p-8 flex items-center justify-center">
        <div>Loading replay...</div>
      </div>
    );
  }

  if (!replay) {
    return (
      <div className="min-h-screen bg-background p-8 flex items-center justify-center">
        <div>Replay not found</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="border-b p-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
          <div>
            <h1 className="text-xl font-semibold">{replay.label}</h1>
            <p className="text-sm text-muted-foreground">
              {replay.events.length} events • {duration.toFixed(1)}s duration
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm">
            Space: Play/Pause
          </Button>
          <Button variant="outline" size="sm">
            ←/→: Frame
          </Button>
          <Button variant="outline" size="sm">
            M: Marker
          </Button>
          <Button variant="outline" size="sm">
            R: Go to Marker
          </Button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Main Video Area */}
        <div className="flex-1 flex flex-col bg-black">
          <div className="flex-1 flex items-center justify-center relative">
            <video
              ref={videoRef}
              className="max-w-full max-h-full"
              controls={false}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            />
          </div>

          {/* Controls */}
          <div className="bg-gray-900 p-4">
            <div className="flex items-center justify-center gap-4 mb-4">
              <Button onClick={togglePlay} size="lg">
                {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              </Button>
              <Button onClick={() => seekFrame(-1)} variant="outline">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button onClick={() => seekFrame(1)} variant="outline">
                <ChevronRight className="h-4 w-4" />
              </Button>
              <div className="text-white text-sm">
                {Math.floor(currentTime / 60)}:{(Math.floor(currentTime % 60)).toString().padStart(2, '0')} / {Math.floor(duration / 60)}:{(Math.floor(duration % 60)).toString().padStart(2, '0')}
              </div>
            </div>

            {/* Timeline */}
            <div className="relative">
              <div
                ref={timelineRef}
                className="h-16 bg-gray-700 rounded cursor-pointer relative overflow-hidden"
                onClick={handleTimelineClick}
              >
                {/* Progress bar */}
                <div
                  className="absolute top-0 left-0 h-full bg-blue-500 opacity-50"
                  style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
                />

                {/* Replay marker */}
                {replayMarker !== null && (
                  <div
                    className="absolute top-0 h-full w-0.5 bg-yellow-500 z-10"
                    style={{ left: `${getEventPosition(replayMarker)}%` }}
                  />
                )}

                {/* Event dots */}
                {replay.events.map((event, idx) => {
                  const pos = getEventPosition(event.timestamp);
                  const eventsAtSameTime = replay.events.filter(e =>
                    Math.abs(e.timestamp - event.timestamp) < 0.1
                  );
                  const offset = eventsAtSameTime.length > 1
                    ? ((eventsAtSameTime.indexOf(event) / eventsAtSameTime.length) - 0.5) * 20
                    : 0;

                  return (
                    <div
                      key={event.id}
                      className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full cursor-pointer hover:scale-125 transition-transform z-20"
                      style={{
                        left: `${pos}%`,
                        backgroundColor: event.labelColor,
                        transform: `translate(-50%, -50%) translateY(${offset}px)`,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        seekToEvent(event);
                      }}
                      title={event.labels.join(', ')}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Events Sidebar */}
        <div className="w-80 border-l bg-background flex flex-col">
          <div className="p-4 border-b">
            <Input
              placeholder="Search by label..."
              value={searchLabel}
              onChange={(e) => setSearchLabel(e.target.value)}
            />
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {filteredEvents.length === 0 ? (
              <div className="text-center text-muted-foreground py-8">
                No events found
              </div>
            ) : (
              filteredEvents.map((event) => (
                <Card key={event.id} className="p-3">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full flex-shrink-0"
                        style={{ backgroundColor: event.labelColor }}
                      />
                      <div className="flex-1">
                        <div className="font-medium text-sm">
                          {event.labels.join(', ')}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {event.timestamp.toFixed(2)}s
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1 mt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedEvent(event)}
                    >
                      <Info className="h-3 w-3 mr-1" />
                      Info
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => seekToEvent(event, false)}
                    >
                      <SkipBack className="h-3 w-3 mr-1" />
                      Seek
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => seekToEvent(event, true)}
                    >
                      <PlayCircle className="h-3 w-3 mr-1" />
                      -1s & Play
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Event Detail Dialog */}
      <Dialog open={!!selectedEvent} onOpenChange={() => setSelectedEvent(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Event Details</DialogTitle>
            <DialogDescription>
              Timestamp: {selectedEvent?.timestamp.toFixed(3)}s
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Labels</label>
              <div className="flex flex-wrap gap-2 mt-1">
                {selectedEvent?.labels.map((label, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-1 rounded text-xs"
                    style={{
                      backgroundColor: selectedEvent.labelColor,
                      color: 'white',
                    }}
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">Data</label>
              <pre className="mt-1 p-3 bg-muted rounded text-xs overflow-auto max-h-96">
                {selectedEvent?.data}
              </pre>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
