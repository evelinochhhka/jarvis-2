/**
 * JARVIS 2 — Apple Music Engine (MusicKit JS)
 * Real access to library, playlists and playback.
 * Requires Apple Developer Token + user authorization.
 */

const MusicEngine = (() => {
  let musicKit = null;
  let isAuthorized = false;
  let developerToken = null;

  const CONFIG_KEY = 'jarvis_music_config';

  // ---------- Init ----------

  function loadConfig() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  }

  /**
   * Load MusicKit script and configure instance.
   * developerToken must be a valid JWT from Apple Developer.
   */
  async function init(developerTokenOverride = null) {
    const cfg = loadConfig();
    developerToken = developerTokenOverride || cfg.developerToken || null;

    if (!developerToken) {
      return {
        status: 'not_configured',
        message: 'Developer Token не задан. Нужен ключ MusicKit из Apple Developer.'
      };
    }

    // Load MusicKit JS if not present
    if (!window.MusicKit) {
      await loadScript('https://js-cdn.music.apple.com/musickit/v3/musickit.js');
    }

    try {
      await window.MusicKit.configure({
        developerToken: developerToken,
        app: {
          name: 'JARVIS 2',
          build: '2.0.0'
        }
      });

      musicKit = window.MusicKit.getInstance();

      // Check existing authorization
      isAuthorized = musicKit.isAuthorized;

      musicKit.addEventListener('authorizationStatusDidChange', () => {
        isAuthorized = musicKit.isAuthorized;
      });

      return {
        status: isAuthorized ? 'authorized' : 'ready',
        message: isAuthorized
          ? 'Apple Music авторизован'
          : 'MusicKit готов. Требуется авторизация пользователя.'
      };
    } catch (e) {
      return {
        status: 'error',
        message: 'Ошибка инициализации MusicKit: ' + (e.message || e)
      };
    }
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Не удалось загрузить MusicKit JS'));
      document.head.appendChild(s);
    });
  }

  // ---------- Authorization ----------

  async function authorize() {
    if (!musicKit) {
      const initResult = await init();
      if (initResult.status === 'error' || initResult.status === 'not_configured') {
        return initResult;
      }
    }

    try {
      await musicKit.authorize();
      isAuthorized = musicKit.isAuthorized;
      return {
        status: isAuthorized ? 'authorized' : 'denied',
        message: isAuthorized
          ? 'Доступ к Apple Music получен'
          : 'Пользователь отклонил авторизацию'
      };
    } catch (e) {
      return {
        status: 'error',
        message: 'Ошибка авторизации: ' + (e.message || e)
      };
    }
  }

  function unauthorize() {
    if (musicKit) {
      musicKit.unauthorize();
      isAuthorized = false;
    }
    return { status: 'unauthorized', message: 'Авторизация снята' };
  }

  // ---------- Library & Playlists ----------

  async function getPlaylists(limit = 50) {
    if (!ensureAuthorized()) return notAuthorized();

    try {
      const response = await musicKit.api.music('/v1/me/library/playlists', {
        limit
      });
      const data = response.data || [];
      return {
        status: 'ok',
        playlists: data.map(p => ({
          id: p.id,
          name: p.attributes?.name || 'Без названия',
          description: p.attributes?.description?.standard || '',
          trackCount: p.attributes?.trackCount || 0,
          canEdit: p.attributes?.canEdit || false
        }))
      };
    } catch (e) {
      return { status: 'error', message: e.message || 'Не удалось получить плейлисты' };
    }
  }

  async function getPlaylistTracks(playlistId, limit = 100) {
    if (!ensureAuthorized()) return notAuthorized();

    try {
      const response = await musicKit.api.music(
        `/v1/me/library/playlists/${playlistId}/tracks`,
        { limit }
      );
      const data = response.data || [];
      return {
        status: 'ok',
        tracks: data.map(t => ({
          id: t.id,
          name: t.attributes?.name || 'Без названия',
          artist: t.attributes?.artistName || '',
          album: t.attributes?.albumName || '',
          durationMs: t.attributes?.durationInMillis || 0
        }))
      };
    } catch (e) {
      return { status: 'error', message: e.message || 'Не удалось получить треки' };
    }
  }

  /**
   * Note: Apple Music API has limited support for "folders".
   * Library playlists are the main accessible structure.
   * Folder hierarchy is not fully exposed in MusicKit the same way as in the native app.
   */
  async function getLibraryPlaylistsGrouped() {
    const result = await getPlaylists(100);
    if (result.status !== 'ok') return result;

    // Simple grouping by name prefix or just return flat list for now
    return {
      status: 'ok',
      message: 'Папки как в приложении Music полностью не отдаются через MusicKit. Доступны плейлисты медиатеки.',
      playlists: result.playlists
    };
  }

  // ---------- Playback ----------

  async function playPlaylist(playlistId) {
    if (!ensureAuthorized()) return notAuthorized();

    try {
      await musicKit.setQueue({ playlist: playlistId });
      await musicKit.play();
      return { status: 'ok', message: 'Воспроизведение плейлиста запущено' };
    } catch (e) {
      return { status: 'error', message: e.message || 'Не удалось начать воспроизведение' };
    }
  }

  async function play() {
    if (!musicKit) return notReady();
    try {
      await musicKit.play();
      return { status: 'ok', message: 'Воспроизведение' };
    } catch (e) {
      return { status: 'error', message: e.message };
    }
  }

  async function pause() {
    if (!musicKit) return notReady();
    try {
      await musicKit.pause();
      return { status: 'ok', message: 'Пауза' };
    } catch (e) {
      return { status: 'error', message: e.message };
    }
  }

  async function skipToNext() {
    if (!musicKit) return notReady();
    try {
      await musicKit.skipToNextItem();
      return { status: 'ok', message: 'Следующий трек' };
    } catch (e) {
      return { status: 'error', message: e.message };
    }
  }

  async function skipToPrevious() {
    if (!musicKit) return notReady();
    try {
      await musicKit.skipToPreviousItem();
      return { status: 'ok', message: 'Предыдущий трек' };
    } catch (e) {
      return { status: 'error', message: e.message };
    }
  }

  function getNowPlaying() {
    if (!musicKit) return null;
    const item = musicKit.nowPlayingItem;
    if (!item) return null;
    return {
      title: item.title,
      artist: item.artistName,
      album: item.albumName,
      isPlaying: musicKit.isPlaying
    };
  }

  // ---------- Helpers ----------

  function ensureAuthorized() {
    return musicKit && musicKit.isAuthorized;
  }

  function notAuthorized() {
    return {
      status: 'unauthorized',
      message: 'Нет авторизации Apple Music. Выполните вход.'
    };
  }

  function notReady() {
    return {
      status: 'not_ready',
      message: 'MusicKit не инициализирован'
    };
  }

  function getStatus() {
    if (!developerToken) {
      return { status: 'not_configured', message: 'Developer Token не задан' };
    }
    if (!musicKit) {
      return { status: 'not_initialized', message: 'MusicKit не инициализирован' };
    }
    if (!isAuthorized) {
      return { status: 'ready', message: 'Ожидает авторизации пользователя' };
    }
    return { status: 'authorized', message: 'Apple Music подключён' };
  }

  function setDeveloperToken(token) {
    developerToken = token;
    const cfg = loadConfig();
    cfg.developerToken = token;
    saveConfig(cfg);
  }

  // Public API
  return {
    init,
    authorize,
    unauthorize,
    getPlaylists,
    getPlaylistTracks,
    getLibraryPlaylistsGrouped,
    playPlaylist,
    play,
    pause,
    skipToNext,
    skipToPrevious,
    getNowPlaying,
    getStatus,
    setDeveloperToken
  };
})();

if (typeof window !== 'undefined') {
  window.JarvisMusic = MusicEngine;
}
