import React, { useEffect, useState } from 'react';
import { api, Replay } from '../lib/api';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Trash2, Play, Video, Server, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Input } from '../components/ui/input';

interface HomePageProps {
  onOpenReplay: (id: number) => void;
  onStartRecording: () => void;
}

export default function HomePage({ onOpenReplay, onStartRecording }: HomePageProps) {
  const [replays, setReplays] = useState<Replay[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [showServerDialog, setShowServerDialog] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [serverPassword, setServerPassword] = useState('');
  const [connectedServers, setConnectedServers] = useState<Array<{ url: string; connected: boolean }>>([]);

  useEffect(() => {
    loadReplays();
    loadServers();
  }, []);

  const loadServers = async () => {
    try {
      const apiBase = typeof window !== 'undefined' && (window as any).electronAPI
        ? `http://localhost:${(window as any).electronAPI.getServerPort()}`
        : window.location.origin;
      const response = await fetch(`${apiBase}/api/external-servers`);
      if (response.ok) {
        const servers = await response.json();
        setConnectedServers(servers);
      }
    } catch (error) {
      console.error('Failed to load servers:', error);
    }
  };

  const handleConnectServer = async () => {
    if (!serverUrl.trim() || !serverPassword.trim()) {
      alert('Please enter both URL and password');
      return;
    }

    try {
      const apiBase = typeof window !== 'undefined' && (window as any).electronAPI
        ? `http://localhost:${(window as any).electronAPI.getServerPort()}`
        : window.location.origin;
      const response = await fetch(`${apiBase}/api/external-servers/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: serverUrl.trim(), password: serverPassword }),
      });

      if (response.ok) {
        setShowServerDialog(false);
        setServerUrl('');
        setServerPassword('');
        loadServers();
      } else {
        alert('Failed to connect to server');
      }
    } catch (error) {
      console.error('Failed to connect:', error);
      alert('Failed to connect to server');
    }
  };

  const handleDisconnectServer = async (url: string) => {
    try {
      const apiBase = typeof window !== 'undefined' && (window as any).electronAPI
        ? `http://localhost:${(window as any).electronAPI.getServerPort()}`
        : window.location.origin;
      await fetch(`${apiBase}/api/external-servers/disconnect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      loadServers();
    } catch (error) {
      console.error('Failed to disconnect:', error);
    }
  };

  const loadReplays = async () => {
    try {
      const data = await api.getReplays();
      setReplays(data);
    } catch (error) {
      console.error('Failed to load replays:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this replay?')) return;

    setDeleting(id);
    try {
      await api.deleteReplay(id);
      setReplays(replays.filter(r => r.id !== id));
    } catch (error) {
      console.error('Failed to delete replay:', error);
      alert('Failed to delete replay');
    } finally {
      setDeleting(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background p-8 flex items-center justify-center">
        <div>Loading replays...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-4xl font-bold mb-2">Video Replay Analysis</h1>
            <p className="text-muted-foreground">Manage and analyze your video replays</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => setShowServerDialog(true)} variant="outline" size="lg">
              <Server className="mr-2 h-4 w-4" />
              Connect Server
            </Button>
            <Button onClick={onStartRecording} size="lg">
              <Video className="mr-2 h-4 w-4" />
              Start Recording
            </Button>
          </div>
        </div>

        {connectedServers.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {connectedServers.map((server) => (
              <div
                key={server.url}
                className="flex items-center gap-2 px-3 py-1 bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200 rounded-md text-sm"
              >
                <Server className="h-3 w-3" />
                <span>{server.url}</span>
                {server.connected && (
                  <button
                    onClick={() => handleDisconnectServer(server.url)}
                    className="ml-2 hover:opacity-70"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {replays.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <Video className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-xl font-semibold mb-2">No replays yet</h3>
              <p className="text-muted-foreground mb-4">Get started by recording your first replay</p>
              <Button onClick={onStartRecording}>
                <Video className="mr-2 h-4 w-4" />
                Start Recording
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {replays.map((replay) => (
              <Card key={replay.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: replay.labelColor }}
                        />
                        <CardTitle className="text-lg">{replay.label}</CardTitle>
                      </div>
                      <CardDescription>
                        {replay.event_count} events • {new Date(replay.created_at).toLocaleDateString()}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => onOpenReplay(replay.id)}
                      className="flex-1"
                      variant="default"
                    >
                      <Play className="mr-2 h-4 w-4" />
                      Open
                    </Button>
                    <Button
                      onClick={() => handleDelete(replay.id)}
                      variant="destructive"
                      size="icon"
                      disabled={deleting === replay.id}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* External Server Connection Dialog */}
      <Dialog open={showServerDialog} onOpenChange={setShowServerDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect to External Server</DialogTitle>
            <DialogDescription>
              Connect to another Video Replay Analysis server for syncing events.
              Note: Recording always uses the local server.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">
                Server URL
              </label>
              <Input
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="http://example.com:8765"
                type="url"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">
                Password
              </label>
              <Input
                value={serverPassword}
                onChange={(e) => setServerPassword(e.target.value)}
                placeholder="Enter server password"
                type="password"
              />
            </div>
            <Button onClick={handleConnectServer} className="w-full">
              Connect
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
