const getApiBase = () => {
  if (typeof window !== 'undefined' && (window as any).electronAPI) {
    return `http://localhost:${(window as any).electronAPI.getServerPort()}`;
  }
  // For web deployment, use relative URLs or env var
  if (typeof window !== 'undefined' && window.location) {
    return window.location.origin;
  }
  return process.env.API_BASE || 'http://localhost:8765';
};

const API_BASE = getApiBase();

export interface Replay {
  id: number;
  label: string;
  video_path: string;
  created_at: string;
  event_count: number;
  labelColor: string;
}

export interface Event {
  id: number;
  timestamp: number;
  data: string;
  labels: string[];
  primaryLabel: string | null;
  labelColor: string;
}

export interface ReplayWithEvents extends Replay {
  events: Event[];
}

export const api = {
  async getReplays(): Promise<Replay[]> {
    const res = await fetch(`${API_BASE}/api/replays`);
    if (!res.ok) throw new Error('Failed to fetch replays');
    return res.json();
  },

  async getReplay(id: number): Promise<ReplayWithEvents> {
    const res = await fetch(`${API_BASE}/api/replays/${id}`);
    if (!res.ok) throw new Error('Failed to fetch replay');
    return res.json();
  },

  async deleteReplay(id: number): Promise<void> {
    const res = await fetch(`${API_BASE}/api/replays/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to delete replay');
  },

  getVideoUrl(videoPath: string): string {
    // videoPath might be full path or relative path, extract filename
    const filename = videoPath.split(/[/\\]/).pop() || videoPath;
    return `${API_BASE}/api/videos/${filename}`;
  },

  async getEvents(replayId: number, label?: string): Promise<Event[]> {
    const url = new URL(`${API_BASE}/api/replays/${replayId}/events`);
    if (label) url.searchParams.set('label', label);
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error('Failed to fetch events');
    return res.json();
  },

  getWebSocketUrl(): string {
    const wsBase = API_BASE.replace('http://', 'ws://').replace('https://', 'wss://');
    return `${wsBase}/api/logEvent`;
  },
};
