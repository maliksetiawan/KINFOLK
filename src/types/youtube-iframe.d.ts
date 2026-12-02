/** Tipe minimal untuk YouTube IFrame Player API (https://developers.google.com/youtube/iframe_api_reference). */

interface YTPlayer {
  loadPlaylist(playlist: string[], index?: number, startSeconds?: number): void;
  cuePlaylist(playlist: string[], index?: number, startSeconds?: number): void;
  playVideo(): void;
  pauseVideo(): void;
  nextVideo(): void;
  playVideoAt(index: number): void;
  getPlayerState(): number;
  getPlaylistIndex(): number;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  destroy(): void;
}

interface YTPlayerEvent {
  target: YTPlayer;
  data: number;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: YTPlayerEvent) => void;
        onStateChange?: (event: YTPlayerEvent) => void;
        onError?: (event: YTPlayerEvent) => void;
      };
    },
  ) => YTPlayer;
  PlayerState: { UNSTARTED: -1; ENDED: 0; PLAYING: 1; PAUSED: 2; BUFFERING: 3; CUED: 5 };
}

interface Window {
  YT?: YTNamespace;
  onYouTubeIframeAPIReady?: () => void;
}
