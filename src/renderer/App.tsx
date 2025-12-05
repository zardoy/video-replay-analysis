import React, { useState } from 'react';
import HomePage from './pages/HomePage';
import VideoPlayerPage from './pages/VideoPlayerPage';
import RecordingPage from './pages/RecordingPage';

type Page = 'home' | 'player' | 'recording';

function App() {
  const [currentPage, setCurrentPage] = useState<Page>('home');
  const [selectedReplayId, setSelectedReplayId] = useState<number | null>(null);

  const navigateToPlayer = (replayId: number) => {
    setSelectedReplayId(replayId);
    setCurrentPage('player');
  };

  if (currentPage === 'player' && selectedReplayId) {
    return <VideoPlayerPage replayId={selectedReplayId} onBack={() => setCurrentPage('home')} />;
  }

  if (currentPage === 'recording') {
    return <RecordingPage onBack={() => setCurrentPage('home')} />;
  }

  return <HomePage onOpenReplay={navigateToPlayer} onStartRecording={() => setCurrentPage('recording')} />;
}

export default App;

