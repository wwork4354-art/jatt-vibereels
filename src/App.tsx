import React, { useState, useRef, useEffect, useCallback, useMemo, lazy, Suspense, startTransition } from 'react';
import {
  ChevronUp,
  ChevronDown,
  Sparkles,
  Music,
  Compass,
  Camera,
  Upload,
  Film,
} from 'lucide-react';
import { INITIAL_VIDEOS } from './data/mockVideos';
import {
  getStoredUsers,
  saveStoredUsers,
  getStoredCurrentUser,
  saveStoredCurrentUser,
  isMainAdminAccount,
  STORAGE_USERS_KEY,
} from './data/mockUsers';
import {
  VideoPost,
  FeedTab,
  UserAccount,
  UserRole,
  UserStatus,
  CreatorProfileData,
  ActivityEvent,
  CommentItem,
  LiveStoryItem,
  DirectSnapMessage,
  DirectSnapRecipient,
} from './types';
import { VideoCard } from './components/VideoCard';
import { LiveStoriesBar } from './components/LiveStoriesBar';
import { SidebarDesktop } from './components/SidebarDesktop';
import { MobileNavigation } from './components/MobileNavigation';
import { TopBar } from './components/TopBar';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LicenseLockScreen } from './components/LicenseLockScreen';
import { GraceWarningBanner } from './components/GraceWarningBanner';
import { EasyPaymentModal } from './components/EasyPaymentModal';
import { BRAND_CONFIG, LicenseCheckResult } from './config/brandConfig';
import { evaluateFullLicenseState, evaluateLicenseSync } from './lib/licenseService';
import { soundEngine } from './utils/soundEngine';
import {
  pauseAndMuteAllActiveMedia,
  registerGlobalMediaLifecycleListeners,
} from './utils/mediaLifecycle';
import { compressImageFile, optimizeThumbnailUrl } from './utils/imageOptimize';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  touchSessionActivity,
  clearSessionActivity,
  sanitizeText,
  sanitizeUsername,
  sanitizeSafeUrl,
  sanitizeBioLinkUrl,
  validateSafeMediaFile,
  checkRateLimit,
  recordRateLimitEvent,
} from './utils/security';
import {
  isStoryActive,
  getStoredLiveStories,
  fetchActiveLiveStories,
  markLiveStoryViewed,
  deleteLiveStoryById,
  getStoredDirectSnaps,
  fetchDirectSnaps,
  sendDirectSnap,
  markDirectSnapViewed,
  markMessagesSeen,
  toggleMessageReaction,
  fetchDirectSendRecipients,
  subscribeToLiveSnapsRealtime,
} from './lib/liveSnapService';
import {
  getAllOfflineSavedPosts,
  getOfflineMediaRecord,
  hydratePostWithOfflineRecord,
  savePostForOffline,
} from './lib/offlineMediaStore';
import { loadPlaybackState, savePlaybackState } from './lib/playbackPersistence';
import {
  buildMergedSocialEdges,
  getFollowRelationship,
  getFollowingList,
  removeFriendInSocialGraph,
  toggleFollowInSocialGraph,
} from './lib/socialGraph';
import { useRamSaverMode } from './lib/ramSaverMode';
import {
  getRegisteredCloudUrl,
  pruneOrphanedBlobs,
  registerPostBlobUrl,
  registerPostCloudUrl,
  revokeBlobsForPost,
  safeRevokeBlobUrl,
} from './lib/blobMemoryManager';
import type { ProfileSubTab } from './components/CreatorProfileView';

// Lazy-load offscreen tabs and modals so initial page load is fast
const CommentsDrawer = lazy(() =>
  import('./components/CommentsDrawer').then((m) => ({ default: m.CommentsDrawer }))
);
const ShareModal = lazy(() =>
  import('./components/ShareModal').then((m) => ({ default: m.ShareModal }))
);
const UploadModal = lazy(() =>
  import('./components/UploadModal').then((m) => ({ default: m.UploadModal }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const TrendsDashboard = lazy(() =>
  import('./components/TrendsDashboard').then((m) => ({ default: m.TrendsDashboard }))
);
const LiveStreamModal = lazy(() =>
  import('./components/LiveStreamModal').then((m) => ({ default: m.LiveStreamModal }))
);
const LiveStreamMainView = lazy(() =>
  import('./components/LiveStreamMainView').then((m) => ({ default: m.LiveStreamMainView }))
);
const DownloadHub = lazy(() =>
  import('./components/DownloadHub').then((m) => ({ default: m.DownloadHub }))
);
const ProCameraModal = lazy(() =>
  import('./components/ProCameraModal').then((m) => ({ default: m.ProCameraModal }))
);
const CreatorProfileView = lazy(() =>
  import('./components/CreatorProfileView').then((m) => ({ default: m.CreatorProfileView }))
);
const CreatorActivityView = lazy(() =>
  import('./components/CreatorActivityView').then((m) => ({ default: m.CreatorActivityView }))
);
const CreatorDirectoryModal = lazy(() =>
  import('./components/CreatorDirectoryModal').then((m) => ({ default: m.CreatorDirectoryModal }))
);
const PublicCreatorProfileView = lazy(() =>
  import('./components/PublicCreatorProfileView').then((m) => ({ default: m.PublicCreatorProfileView }))
);
const DirectSnapsModal = lazy(() =>
  import('./components/DirectSnapsModal').then((m) => ({ default: m.DirectSnapsModal }))
);
const TemplatesStudioView = lazy(() =>
  import('./components/TemplatesStudioView').then((m) => ({ default: m.TemplatesStudioView }))
);
const PhotoVideoEditorModal = lazy(() =>
  import('./components/PhotoVideoEditorModal').then((m) => ({ default: m.PhotoVideoEditorModal }))
);
const AIGeneratorModal = lazy(() =>
  import('./components/AIGeneratorModal').then((m) => ({ default: m.AIGeneratorModal }))
);
const LudoGameView = lazy(() =>
  import('./components/LudoGameView').then((m) => ({ default: m.LudoGameView }))
);

const LazyTabFallback = () => (
  <div className="w-full h-full bg-neutral-950 p-4 flex flex-col items-center justify-center gap-3 [transform:translate3d(0,0,0)]">
    <div className="w-9 h-9 rounded-full border-2 border-neutral-800 border-t-pink-500 animate-spin" />
    <span className="text-xs font-bold text-neutral-400">Loading...</span>
  </div>
);

const LazyModalFallback = () => (
  <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 [transform:translate3d(0,0,0)]">
    <div className="w-full max-w-lg rounded-3xl bg-neutral-950 border border-neutral-800 p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-neutral-900" />
          <div className="space-y-1.5">
            <div className="h-4 w-36 rounded-md bg-neutral-800" />
            <div className="h-3 w-24 rounded-md bg-neutral-900" />
          </div>
        </div>
        <div className="w-8 h-8 rounded-full bg-neutral-900" />
      </div>
      <div className="w-full aspect-video rounded-2xl bg-neutral-900/90" />
      <div className="grid grid-cols-2 gap-2.5">
        <div className="h-10 rounded-xl bg-neutral-900" />
        <div className="h-10 rounded-xl bg-neutral-800" />
      </div>
    </div>
  </div>
);
import { supabase, isSupabaseConfigured } from './lib/supabase';
import {
  USER_PROFILE_ID_KEY,
  SupabasePostRow,
  SupabaseCommentRow,
  SupabaseInteractionRow,
  getOrCreateUserProfileId,
  getStoredLikedPostIds,
  saveStoredLikedPostIds,
  getStoredSavedPostIds,
  saveStoredSavedPostIds,
  getStoredFollowedUsernames,
  saveStoredFollowedUsernames,
  getStoredLocalPosts,
  saveLocalPostRecord,
  getStoredPostMetrics,
  getStoredPostComments,
  savePostCommentsForPost,
  getPostAudioMeta,
  getPostAllowDownload,
  updatePostAllowDownload,
  getStoredActivityEvents,
  getActivityLastReadAt,
  setActivityLastReadAt,
  fileToPersistentDataUrl,
  fetchGlobalPosts,
  fetchPostsByUser,
  fetchUserProfileFromSupabase,
  fetchCommentsFromSupabase,
  fetchActivityEventsFromSupabase,
  uploadMediaToReelsBucket,
  createGlobalPostInSupabase,
  updatePostMetricsInSupabase,
  createCommentInSupabase,
  recordActivityEventInSupabase,
  upsertUserProfileInSupabase,
  mapSupabaseRowToVideoPost,
  mapSupabaseCommentRow,
  mapSupabaseInteractionRow,
  adjustCreatorFollowerDelta,
  normalizeCreatorUsername,
  GLOBAL_FEED_CACHE_KEY,
  USERS_BROADCAST_CHANNEL,
  broadcastUsersSync,
  syncRegisteredUserToCloud,
  fetchRegisteredUsersFromCloud,
  deletePostEverywhere,
} from './lib/supabaseService';

const CREATOR_PROFILE_STORAGE_KEY = 'jatt_creator_profile';

function getCachedGlobalFeedPosts(): VideoPost[] {
  try {
    const raw = localStorage.getItem(GLOBAL_FEED_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((p) => p && typeof p.videoUrl === 'string' && !p.videoUrl.startsWith('blob:'));
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function saveCachedGlobalFeedPosts(posts: VideoPost[]): void {
  try {
    const cacheable = posts
      .filter((p) => p.isSupabasePost && p.videoUrl && !p.videoUrl.startsWith('blob:') && !p.videoUrl.startsWith('data:'))
      .slice(0, 40);
    localStorage.setItem(GLOBAL_FEED_CACHE_KEY, JSON.stringify(cacheable));
  } catch {
    // ignore quota errors
  }
}

const getInitialCreatorProfile = (user: UserAccount | null): CreatorProfileData => {
  const profileId = getOrCreateUserProfileId();

  try {
    const raw = localStorage.getItem(CREATOR_PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.name === 'string' && typeof parsed.username === 'string') {
        const resolvedId = typeof parsed.id === 'string' && parsed.id ? parsed.id : profileId;
        localStorage.setItem(USER_PROFILE_ID_KEY, resolvedId);
        return {
          id: resolvedId,
          name: parsed.name,
          username: parsed.username,
          bio: parsed.bio || '',
          bioLink: sanitizeBioLinkUrl(parsed.bioLink || ''),
          avatar: parsed.avatar || 'https://i.ibb.co/4RL7mmcB/Cinematic-Urban-Fashion-Poster.png',
          baseFollowers:
            typeof parsed.baseFollowers === 'number' && parsed.baseFollowers !== 12400
              ? parsed.baseFollowers
              : 0,
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    id: profileId,
    name: user?.name || 'Jatt Creator',
    username: user?.username || 'jatt_official',
    bio: user?.bio || 'Creating neon vibes & Punjabi reels on Jatt VibeReels.',
    bioLink: sanitizeBioLinkUrl(user?.bioLink || ''),
    avatar: user?.avatar || 'https://i.ibb.co/4RL7mmcB/Cinematic-Urban-Fashion-Poster.png',
    baseFollowers: 0,
  };
};

function mergeCommentsLists(baseList: CommentItem[], extraList: CommentItem[]): CommentItem[] {
  if (!extraList || extraList.length === 0) return baseList;
  const seen = new Set(baseList.map((c) => c.id));
  const merged = [...baseList];
  for (const item of extraList) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.unshift(item);
    }
  }
  return merged;
}

function hydrateVideosFromStorage(
  baseList: VideoPost[],
  currentUserId: string,
  currentUsername: string
): VideoPost[] {
  const likedIds = getStoredLikedPostIds();
  const savedIds = getStoredSavedPostIds();
  const followedUsernames = getStoredFollowedUsernames();
  const localPosts = getStoredLocalPosts();
  const metricsMap = getStoredPostMetrics();
  const commentsMap = getStoredPostComments();

  const seenIds = new Set<string>();
  const combined = [...localPosts, ...baseList].filter((v) => {
    if (seenIds.has(v.id)) return false;
    seenIds.add(v.id);
    return true;
  });

  return combined.map((v) => {
    const m = metricsMap[v.id];
    const extraComments = commentsMap[v.id] || [];
    const mergedComments = mergeCommentsLists(v.commentsList || [], extraComments);
    const isMine =
      v.userId === currentUserId ||
      Boolean(v.isUserUploaded) ||
      v.creator.username.toLowerCase() === currentUsername.toLowerCase();

    const savedSound = getPostAudioMeta(v.id, v.videoUrl);
    const resolvedAllowDownload =
      v.allowDownload === false ? false : getPostAllowDownload(v.id, v.videoUrl);

    return {
      ...v,
      allowDownload: resolvedAllowDownload,
      isUserUploaded: isMine,
      sound: savedSound || v.sound,
      isLiked: likedIds.has(v.id) ? true : v.isLiked && m?.likes === undefined ? v.isLiked : likedIds.has(v.id),
      isSaved: savedIds.has(v.id) ? true : v.isSaved && m?.saves === undefined ? v.isSaved : savedIds.has(v.id),
      creator: {
        ...v.creator,
        isFollowing: followedUsernames.has(v.creator.username) || v.creator.isFollowing,
      },
      commentsList: mergedComments,
      stats: {
        views: m?.views !== undefined ? Math.max(v.stats.views, m.views) : v.stats.views,
        likes: m?.likes !== undefined ? m.likes : v.stats.likes,
        comments: Math.max(
          m?.comments !== undefined ? m.comments : v.stats.comments,
          mergedComments.length
        ),
        shares: m?.shares !== undefined ? Math.max(v.stats.shares, m.shares) : v.stats.shares,
        saves: m?.saves !== undefined ? m.saves : v.stats.saves,
        downloads:
          m?.downloads !== undefined ? Math.max(v.stats.downloads, m.downloads) : v.stats.downloads,
      },
    };
  });
}

function filterFeedVideos(
  list: VideoPost[],
  tab: FeedTab,
  selectedTag: string | null
): VideoPost[] {
  if (
    tab === 'live' ||
    tab === 'downloads' ||
    tab === 'templates' ||
    tab === 'games' ||
    tab === 'profile' ||
    tab === 'activity' ||
    tab === 'channel'
  ) {
    return [];
  }
  const filtered = list.filter((v) => {
    if (selectedTag) {
      return v.hashtags.includes(selectedTag);
    }
    if (tab === 'saved') {
      return v.isSaved;
    }
    if (tab === 'following') {
      return v.creator.isFollowing;
    }
    return true;
  });

  if (tab === 'trending') {
    return [...filtered].sort(
      (a, b) =>
        b.stats.views + b.stats.likes * 3 - (a.stats.views + a.stats.likes * 3)
    );
  }
  return filtered;
}

export default function App() {
  const [licenseStatus, setLicenseStatus] = useState<LicenseCheckResult>(() =>
    evaluateLicenseSync()
  );
  const [isGracePaymentOpen, setIsGracePaymentOpen] = useState(false);

  const refreshRemoteLicense = useCallback(async () => {
    const next = await evaluateFullLicenseState();
    setLicenseStatus(next);
  }, []);

  useEffect(() => {
    if (!BRAND_CONFIG.enableRentalLock) return;
    // Defer remote license network fetch by 2s after first paint so feed loads instantaneously
    const bootDelayTimer = window.setTimeout(() => {
      void refreshRemoteLicense();
    }, 2000);
    const interval = window.setInterval(() => {
      void refreshRemoteLicense();
    }, 60_000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState !== 'hidden') {
        void refreshRemoteLicense();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.clearTimeout(bootDelayTimer);
      window.clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [refreshRemoteLicense]);

  useEffect(() => {
    document.title = BRAND_CONFIG.appName;
    document.documentElement.style.setProperty('--brand-accent', BRAND_CONFIG.accentColor);
    document.documentElement.style.setProperty(
      '--brand-secondary-accent',
      BRAND_CONFIG.secondaryAccentColor
    );
  }, []);

  const [users, setUsers] = useState<UserAccount[]>(getStoredUsers);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(getStoredCurrentUser);
  const [creatorProfile, setCreatorProfile] = useState<CreatorProfileData>(() =>
    getInitialCreatorProfile(getStoredCurrentUser())
  );
  const [videos, setVideos] = useState<VideoPost[]>(() => {
    const initialProf = getInitialCreatorProfile(getStoredCurrentUser());
    const cachedCloud = getCachedGlobalFeedPosts();
    const seen = new Set<string>();
    const combinedBase = [...cachedCloud, ...INITIAL_VIDEOS].filter((v) => {
      if (seen.has(v.id)) return false;
      seen.add(v.id);
      return true;
    });
    return hydrateVideosFromStorage(combinedBase, initialProf.id, initialProf.username);
  });
  const [activityEvents, setActivityEvents] = useState<ActivityEvent[]>(getStoredActivityEvents);
  const [lastReadActivityAt, setLastReadActivityAt] = useState<string>(getActivityLastReadAt);

  const [savedInitialPlayback] = useState(() => loadPlaybackState());
  const [currentTab, setCurrentTab] = useState<FeedTab>(() => {
    if (!savedInitialPlayback) return 'foryou';
    if (savedInitialPlayback.activeTab === 'channel' && !savedInitialPlayback.selectedChannelUsername) {
      return 'foryou';
    }
    return savedInitialPlayback.activeTab;
  });
  const [selectedTag, setSelectedTag] = useState<string | null>(
    () => savedInitialPlayback?.selectedTag ?? null
  );
  const [selectedChannelUsername, setSelectedChannelUsername] = useState<string | null>(
    () => savedInitialPlayback?.selectedChannelUsername ?? null
  );
  const [activeIndex, setActiveIndex] = useState<number>(() => {
    if (!savedInitialPlayback?.videoId) return 0;
    const restoredTab: FeedTab =
      savedInitialPlayback.activeTab === 'channel' && !savedInitialPlayback.selectedChannelUsername
        ? 'foryou'
        : savedInitialPlayback.activeTab;
    const filtered = filterFeedVideos(
      videos,
      restoredTab,
      savedInitialPlayback.selectedTag ?? null
    );
    const matchedIndex = filtered.findIndex((v) => v.id === savedInitialPlayback.videoId);
    return matchedIndex >= 0 ? matchedIndex : 0;
  });
  const [isMuted, setIsMuted] = useState(true);

  // Modals state
  const [commentsVideo, setCommentsVideo] = useState<VideoPost | null>(null);
  const [shareVideo, setShareVideo] = useState<VideoPost | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [preselectedUploadFile, setPreselectedUploadFile] = useState<File | null>(null);
  const [isProCameraOpen, setIsProCameraOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorInitialFile, setEditorInitialFile] = useState<File | null>(null);
  const [isAIGeneratorOpen, setIsAIGeneratorOpen] = useState(false);
  const [isTrendsOpen, setIsTrendsOpen] = useState(false);
  const [isLiveOpen, setIsLiveOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [isCreatorSearchOpen, setIsCreatorSearchOpen] = useState(false);
  const [liveStories, setLiveStories] = useState<LiveStoryItem[]>(getStoredLiveStories);
  const [directSnaps, setDirectSnaps] = useState<DirectSnapMessage[]>(getStoredDirectSnaps);
  const [directRecipients, setDirectRecipients] = useState<DirectSnapRecipient[]>([]);
  const [isDirectSnapsOpen, setIsDirectSnapsOpen] = useState(false);
  const [dmTargetPartner, setDmTargetPartner] = useState<DirectSnapRecipient | null>(null);
  const [isStoriesBarOpen, setIsStoriesBarOpen] = useState(false);
  const [storiesDragOffsetPx, setStoriesDragOffsetPx] = useState<number | null>(null);
  const [isMobileBottomNavOpen, setIsMobileBottomNavOpen] = useState(false);
  const [feedControlsSide, setFeedControlsSide] = useState<'left' | 'right'>(() => {
    try {
      const saved = localStorage.getItem('jatt_feed_controls_side');
      if (saved === 'left' || saved === 'right') return saved;
    } catch {
      // ignore storage failures
    }
    return 'left';
  });
  const handleToggleFeedControlsSide = useCallback(() => {
    setFeedControlsSide((prev) => {
      const next = prev === 'left' ? 'right' : 'left';
      try {
        localStorage.setItem('jatt_feed_controls_side', next);
      } catch {
        // ignore storage failures
      }
      return next;
    });
  }, []);
  const [isCleanScreenMode, setIsCleanScreenMode] = useState(false);
  const handleToggleCleanScreenMode = useCallback(() => {
    setIsCleanScreenMode((prev) => !prev);
  }, []);
  const [snapReplyTarget, setSnapReplyTarget] = useState<DirectSnapRecipient | null>(null);
  const [followGraphVersion, setFollowGraphVersion] = useState(0);
  const [profileInitialSubTab, setProfileInitialSubTab] = useState<ProfileSubTab | undefined>(
    undefined
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const isOnline = useOnlineStatus();
  const { isRamSaverMode } = useRamSaverMode();
  const revokedOfflineIdsRef = useRef<Set<string>>(new Set());

  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const lastFeedScrollTopRef = useRef<number>(0);
  const storiesSwipeRef = useRef<{
    active: boolean;
    startY: number;
    startX: number;
    fromTopZone: boolean;
    atFeedTop: boolean;
    wasOpen: boolean;
    engaged: boolean;
    lastDeltaY: number;
  } | null>(null);
  const videosRef = useRef<VideoPost[]>(videos);
  const activityEventsRef = useRef<ActivityEvent[]>(activityEvents);
  const activeIndexRef = useRef<number>(activeIndex);
  const scrollRafRef = useRef<number | null>(null);
  const expectedVideoIdRef = useRef<string>(savedInitialPlayback?.videoId || '');
  const needsScrollSyncRef = useRef<boolean>(activeIndex > 0);
  useEffect(() => {
    videosRef.current = videos;
  }, [videos]);
  useEffect(() => {
    activityEventsRef.current = activityEvents;
  }, [activityEvents]);
  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);
  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (currentTab !== 'foryou' && currentTab !== 'following') {
      setIsStoriesBarOpen(false);
      setStoriesDragOffsetPx(null);
    }
  }, [currentTab]);

  // Merge incoming user records without losing local timestamps or newly registered entries
  const mergeUsersList = useCallback(
    (incoming: UserAccount[], base: UserAccount[]): UserAccount[] => {
      const result: UserAccount[] = [...base];
      for (const u of incoming) {
        const keyLower = u.username.toLowerCase();
        const existingIdx = result.findIndex(
          (item) => item.id === u.id || item.username.toLowerCase() === keyLower
        );
        if (existingIdx === -1) {
          result.push(u);
        } else {
          const existing = result[existingIdx];
          const existingActive = existing.lastActiveAt
            ? new Date(existing.lastActiveAt).getTime()
            : 0;
          const nextActive = u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : 0;
          result[existingIdx] = {
            ...existing,
            ...u,
            phone: u.phone || existing.phone,
            createdAtIso: existing.createdAtIso || u.createdAtIso,
            lastActiveAt:
              nextActive >= existingActive
                ? u.lastActiveAt || existing.lastActiveAt
                : existing.lastActiveAt,
          };
        }
      }
      return result;
    },
    []
  );

  // Sync users to localStorage + BroadcastChannel across tabs
  const updateUsers = useCallback((newUsers: UserAccount[]) => {
    setUsers(newUsers);
    saveStoredUsers(newUsers);
    broadcastUsersSync(newUsers);
  }, []);

  // Sync current user to localStorage
  const updateCurrentUser = useCallback((user: UserAccount | null) => {
    setCurrentUser(user);
    saveStoredCurrentUser(user);
  }, []);

  const refreshLiveUsers = useCallback(() => {
    const stored = getStoredUsers();
    setUsers((prev) => mergeUsersList(stored, prev));
    if (typeof navigator === 'undefined' || navigator.onLine) {
      void fetchRegisteredUsersFromCloud().then((cloudUsers) => {
        if (cloudUsers.length > 0) {
          setUsers((prev) => {
            const merged = mergeUsersList(cloudUsers, prev);
            saveStoredUsers(merged);
            return merged;
          });
        }
      });
    }
  }, [mergeUsersList]);

  // Listen for real-time cross-tab registrations & defer cloud user sync by 2s after first paint
  useEffect(() => {
    const bootDelayTimer = window.setTimeout(() => {
      refreshLiveUsers();
    }, 2000);

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_USERS_KEY) {
        const latest = getStoredUsers();
        setUsers((prev) => mergeUsersList(latest, prev));
      }
    };
    window.addEventListener('storage', handleStorageChange);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(USERS_BROADCAST_CHANNEL);
        bc.onmessage = (ev) => {
          if (ev.data?.type === 'USERS_SYNC' && Array.isArray(ev.data.users)) {
            setUsers((prev) => {
              const merged = mergeUsersList(ev.data.users as UserAccount[], prev);
              saveStoredUsers(merged);
              return merged;
            });
          }
        };
      }
    } catch {
      // ignore BroadcastChannel failures
    }

    const heartbeatTimer = window.setInterval(() => {
      if (currentUser) {
        const nowIso = new Date().toISOString();
        const refreshedUser: UserAccount = {
          ...currentUser,
          lastActiveAt: nowIso,
          isOnline: true,
        };
        setCurrentUser(refreshedUser);
        saveStoredCurrentUser(refreshedUser);
        setUsers((prev) => {
          const updated = prev.map((u) =>
            u.id === refreshedUser.id || u.username.toLowerCase() === refreshedUser.username.toLowerCase()
              ? { ...u, lastActiveAt: nowIso, isOnline: true }
              : u
          );
          saveStoredUsers(updated);
          broadcastUsersSync(updated);
          return updated;
        });
        void syncRegisteredUserToCloud(refreshedUser);
      }
      if (isAdminPanelOpen) {
        refreshLiveUsers();
      }
    }, 20_000);

    return () => {
      window.clearTimeout(bootDelayTimer);
      window.removeEventListener('storage', handleStorageChange);
      bc?.close();
      window.clearInterval(heartbeatTimer);
    };
  }, [currentUser, isAdminPanelOpen, mergeUsersList, refreshLiveUsers]);

  // Show brief toast notification
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Keep active user session permanently persisted across reloads and app updates (never auto-logout)
  useEffect(() => {
    if (!currentUser) return;
    saveStoredCurrentUser(currentUser);
  }, [currentUser]);

  // Load global posts, user's own posts, comments & activity from Supabase + listen for real-time changes
  useEffect(() => {
    let isCancelled = false;

    const loadCloudData = async () => {
      const [globalPosts, myCloudPosts, cloudProfile, commentsMap, cloudEvents] =
        await Promise.all([
          fetchGlobalPosts(creatorProfile.id, creatorProfile.username),
          fetchPostsByUser(creatorProfile.id, creatorProfile.username, creatorProfile.id),
          fetchUserProfileFromSupabase({ id: creatorProfile.id }),
          fetchCommentsFromSupabase(),
          fetchActivityEventsFromSupabase(),
        ]);

      if (isCancelled) return;

      if (cloudProfile && cloudProfile.id === creatorProfile.id) {
        setCreatorProfile((prev) => ({
          ...prev,
          name: cloudProfile.name || prev.name,
          username: cloudProfile.username || prev.username,
          bio: cloudProfile.bio || prev.bio,
          bioLink:
            cloudProfile.bioLink !== undefined
              ? sanitizeBioLinkUrl(cloudProfile.bioLink || '')
              : prev.bioLink || '',
          avatar: cloudProfile.avatar || prev.avatar,
        }));
      }

      if (cloudEvents.length > 0) {
        setActivityEvents(cloudEvents);
      }

      const combinedCloud = [...myCloudPosts, ...globalPosts];
      if (combinedCloud.length > 0) {
        saveCachedGlobalFeedPosts(combinedCloud);
      }
      if (combinedCloud.length > 0 || Object.keys(commentsMap).length > 0) {
        setVideos((prev) => {
          const cloudMap = new Map<string, VideoPost>();
          for (const p of combinedCloud) {
            if (!cloudMap.has(p.id)) cloudMap.set(p.id, p);
          }
          const mergedRemote = Array.from(cloudMap.values()).map((p) => {
            const cList = mergeCommentsLists(p.commentsList, commentsMap[p.id] || []);
            return {
              ...p,
              commentsList: cList,
              stats: {
                ...p.stats,
                comments: Math.max(p.stats.comments, cList.length),
              },
            };
          });
          const remaining = prev
            .filter((v) => !cloudMap.has(v.id))
            .map((v) => {
              const cList = mergeCommentsLists(v.commentsList, commentsMap[v.id] || []);
              return {
                ...v,
                commentsList: cList,
                stats: {
                  ...v.stats,
                  comments: Math.max(v.stats.comments, cList.length),
                },
              };
            });
          return [...mergedRemote, ...remaining];
        });
      }
    };

    // Hydrate locally cached offline videos/audio blobs from IndexedDB on startup / offline mode
    const hydrateFromOfflineDB = async () => {
      const offlineRecords = await getAllOfflineSavedPosts();
      if (isCancelled || offlineRecords.length === 0) return;
      const offlineMap = new Map(offlineRecords.map((r) => [r.id, r]));

      setVideos((prev) => {
        const updated = prev.map((v) => {
          const rec = offlineMap.get(v.id);
          if (!rec) return v;
          if (!isOnline || !v.videoUrl || v.videoUrl.startsWith('blob:')) {
            return hydratePostWithOfflineRecord(v, rec);
          }
          return v;
        });
        const existingIds = new Set(updated.map((v) => v.id));
        const missingOfflinePosts = offlineRecords
          .filter((rec) => !existingIds.has(rec.id))
          .map((rec) => hydratePostWithOfflineRecord(rec.post, rec));
        return missingOfflinePosts.length > 0 ? [...missingOfflinePosts, ...updated] : updated;
      });
    };

    void hydrateFromOfflineDB();

    // Delay non-critical background cloud sync & realtime subscriptions by 2000ms after first paint
    // Heavy tabs (Ludo Pro, MOVIX, AI Studio, World Color Picker) are strictly lazy-loaded ONLY when clicked
    let activeChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    const backgroundBootTimer = window.setTimeout(() => {
      if (isCancelled) return;
      if (isOnline) {
        void loadCloudData();
      }
      if (!supabase || !isSupabaseConfigured) return;

      const client = supabase;
      activeChannel = client
        .channel('global-posts-feed')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'posts' },
          (payload) => {
            if (payload.eventType === 'INSERT' && payload.new) {
              const row = payload.new as SupabasePostRow;
              if (!row?.media_url) return;
              const likedIds = getStoredLikedPostIds();
              const savedIds = getStoredSavedPostIds();
              const followedUsernames = getStoredFollowedUsernames();
              const mapped = mapSupabaseRowToVideoPost(
                row,
                likedIds,
                creatorProfile.id,
                savedIds,
                followedUsernames,
                creatorProfile.username
              );
              setVideos((prev) => {
                if (prev.some((v) => v.id === mapped.id)) return prev;
                return [mapped, ...prev];
              });
            } else if (payload.eventType === 'UPDATE' && payload.new) {
              const row = payload.new as SupabasePostRow;
              const rowId = String(row.id);
              setVideos((prev) =>
                prev.map((v) =>
                  v.id === rowId
                    ? {
                        ...v,
                        description: row.caption || v.description,
                        stats: {
                          ...v.stats,
                          views:
                            typeof row.views_count === 'number'
                              ? Math.max(v.stats.views, row.views_count)
                              : v.stats.views,
                          likes:
                            typeof row.likes_count === 'number'
                              ? Math.max(0, row.likes_count)
                              : v.stats.likes,
                          comments:
                            typeof row.comments_count === 'number'
                              ? Math.max(v.stats.comments, row.comments_count)
                              : v.stats.comments,
                          saves:
                            typeof row.saves_count === 'number'
                              ? Math.max(0, row.saves_count)
                              : v.stats.saves,
                          downloads:
                            typeof row.downloads_count === 'number'
                              ? Math.max(v.stats.downloads, row.downloads_count)
                              : v.stats.downloads,
                        },
                      }
                    : v
                )
              );
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'post_comments' },
          (payload) => {
            if (!payload.new) return;
            const row = payload.new as SupabaseCommentRow;
            const postId = String(row.post_id);
            const mappedComment = mapSupabaseCommentRow(row);
            setVideos((prev) =>
              prev.map((v) => {
                if (v.id !== postId) return v;
                if (v.commentsList.some((c) => c.id === mappedComment.id)) return v;
                const nextList = [mappedComment, ...v.commentsList];
                savePostCommentsForPost(postId, nextList);
                return {
                  ...v,
                  commentsList: nextList,
                  stats: { ...v.stats, comments: Math.max(v.stats.comments + 1, nextList.length) },
                };
              })
            );
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'post_interactions' },
          (payload) => {
            if (!payload.new) return;
            const row = payload.new as SupabaseInteractionRow;
            const mappedEvent = mapSupabaseInteractionRow(row);
            setActivityEvents((prev) => {
              if (prev.some((ev) => ev.id === mappedEvent.id)) return prev;
              return [mappedEvent, ...prev].slice(0, 200);
            });
          }
        )
        .subscribe();
    }, 2000);

    return () => {
      isCancelled = true;
      window.clearTimeout(backgroundBootTimer);
      if (activeChannel && supabase) {
        supabase.removeChannel(activeChannel);
      }
    };
  }, [creatorProfile.id, creatorProfile.username, isOnline]);

  // Load & sync 24-hour Live Stories + Direct Snaps + Direct Send friend recipients (deferred 2s after first paint)
  useEffect(() => {
    let cancelled = false;
    let unsubscribeRealtime: (() => void) | null = null;

    const loadSnapsAndStories = async () => {
      const [stories, snaps, recipients] = await Promise.all([
        fetchActiveLiveStories(),
        fetchDirectSnaps(),
        fetchDirectSendRecipients(videosRef.current, creatorProfile, users),
      ]);
      if (cancelled) return;
      setLiveStories(stories);
      setDirectSnaps(snaps);
      setDirectRecipients(recipients);
    };

    const bootDelayTimer = window.setTimeout(() => {
      if (cancelled) return;
      void loadSnapsAndStories();

      unsubscribeRealtime = subscribeToLiveSnapsRealtime({
        onNewStory: (story) => {
          setLiveStories((prev) => [story, ...prev.filter((s) => s.id !== story.id)]);
        },
        onNewDirectSnap: (snap) => {
          setDirectSnaps((prev) => [snap, ...prev.filter((m) => m.id !== snap.id)]);
          const ownClean = normalizeCreatorUsername(creatorProfile.username);
          const senderClean = normalizeCreatorUsername(snap.senderUsername);
          const isFromMe =
            snap.senderId === creatorProfile.id || (Boolean(ownClean) && senderClean === ownClean);
          if (
            !isFromMe &&
            (snap.recipientId === creatorProfile.id ||
              (ownClean && normalizeCreatorUsername(snap.recipientUsername) === ownClean))
          ) {
            showToast(
              snap.textMessage && !snap.mediaUrl
                ? `New message from @${snap.senderUsername}`
                : `New Live Snap from @${snap.senderUsername}!`
            );
          }
        },
        onMessagesSeen: (messageIds) => {
          const idSet = new Set(messageIds);
          setDirectSnaps((prev) =>
            prev.map((m) =>
              idSet.has(m.id) ? { ...m, isViewed: true, deliveryStatus: 'seen' as const } : m
            )
          );
        },
        onMessageReaction: (messageId, reactions) => {
          setDirectSnaps((prev) =>
            prev.map((m) =>
              m.id === messageId
                ? { ...m, reactions: Object.keys(reactions).length > 0 ? reactions : undefined }
                : m
            )
          );
        },
      });
    }, 2000);

    const expiryPruner = window.setInterval(() => {
      const now = Date.now();
      setLiveStories((prev) => prev.filter((s) => isStoryActive(s, now)));
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearTimeout(bootDelayTimer);
      unsubscribeRealtime?.();
      window.clearInterval(expiryPruner);
    };
  }, [creatorProfile, users, showToast]);

  // Update creator profile and persist to localStorage + Supabase
  const handleUpdateCreatorProfile = useCallback(
    (updated: CreatorProfileData) => {
      const cleanUsername = sanitizeUsername(updated.username) || updated.username;
      const cleanBioLink = sanitizeBioLinkUrl(updated.bioLink || '');
      const sanitizedProfile: CreatorProfileData = {
        ...updated,
        name: sanitizeText(updated.name, 60) || cleanUsername,
        username: cleanUsername,
        bio: sanitizeText(updated.bio, 250),
        bioLink: cleanBioLink,
        avatar:
          sanitizeSafeUrl(updated.avatar) ||
          'https://i.ibb.co/4RL7mmcB/Cinematic-Urban-Fashion-Poster.png',
      };
      setCreatorProfile(sanitizedProfile);
      try {
        localStorage.setItem(USER_PROFILE_ID_KEY, sanitizedProfile.id);
        localStorage.setItem(CREATOR_PROFILE_STORAGE_KEY, JSON.stringify(sanitizedProfile));
      } catch {
        // ignore storage errors
      }

      void upsertUserProfileInSupabase(sanitizedProfile);

      if (currentUser) {
        const nowIso = new Date().toISOString();
        const updatedCurrentUser: UserAccount = {
          ...currentUser,
          name: sanitizedProfile.name,
          username: sanitizedProfile.username,
          bio: sanitizedProfile.bio,
          bioLink: sanitizedProfile.bioLink,
          avatar: sanitizedProfile.avatar,
          createdAtIso: currentUser.createdAtIso || nowIso,
          lastActiveAt: nowIso,
          isOnline: true,
        };
        updateCurrentUser(updatedCurrentUser);
        const matchIdx = users.findIndex(
          (u) =>
            u.id === currentUser.id ||
            u.username.toLowerCase() === currentUser.username.toLowerCase()
        );
        const updatedUsers =
          matchIdx >= 0
            ? users.map((u, idx) => (idx === matchIdx ? updatedCurrentUser : u))
            : [updatedCurrentUser, ...users];
        updateUsers(updatedUsers);
        void syncRegisteredUserToCloud(updatedCurrentUser);
      } else {
        const normalizedHandle = sanitizedProfile.username.toLowerCase();
        const existingIdx = users.findIndex(
          (u) =>
            u.id === sanitizedProfile.id ||
            u.username.toLowerCase() === normalizedHandle
        );
        const nowIso = new Date().toISOString();
        const joinedLabel = new Date(nowIso).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });

        if (existingIdx >= 0) {
          const updatedUsers = users.map((u, idx) =>
            idx === existingIdx
              ? {
                  ...u,
                  name: sanitizedProfile.name,
                  username: sanitizedProfile.username,
                  bio: sanitizedProfile.bio,
                  bioLink: sanitizedProfile.bioLink,
                  avatar: sanitizedProfile.avatar,
                  lastActiveAt: nowIso,
                  isOnline: true,
                }
              : u
          );
          updateUsers(updatedUsers);
          void syncRegisteredUserToCloud(updatedUsers[existingIdx]);
        } else {
          const createdProfileUser: UserAccount = {
            id: sanitizedProfile.id,
            name: sanitizedProfile.name,
            username: sanitizedProfile.username,
            email: `${normalizedHandle}@jattvibereels.app`,
            avatar: sanitizedProfile.avatar,
            role: 'creator',
            status: 'active',
            joinedAt: joinedLabel,
            createdAtIso: nowIso,
            lastActiveAt: nowIso,
            isOnline: true,
            videosCount: 0,
            bio: sanitizedProfile.bio || 'Creator on Jatt VibeReels',
            bioLink: sanitizedProfile.bioLink,
          };
          updateUsers([...users, createdProfileUser]);
          void syncRegisteredUserToCloud(createdProfileUser);
        }
      }

      setVideos((prev) =>
        prev.map((v) =>
          v.userId === sanitizedProfile.id ||
          v.isUserUploaded ||
          v.creator.username.toLowerCase() === sanitizedProfile.username.toLowerCase()
            ? {
                ...v,
                isUserUploaded: true,
                creator: {
                  ...v.creator,
                  name: sanitizedProfile.name,
                  username: sanitizedProfile.username,
                  avatar: sanitizedProfile.avatar,
                  bio: sanitizedProfile.bio,
                  bioLink: sanitizedProfile.bioLink,
                },
              }
            : v
        )
      );
    },
    [currentUser, users, updateCurrentUser, updateUsers]
  );

  // Cross-device Profile & Posts Sync by @username
  const handleSyncProfileByUsername = useCallback(
    async (rawUsername: string): Promise<boolean> => {
      const clean = rawUsername.trim().replace(/^@+/, '').toLowerCase();
      if (!clean) return false;

      const foundProfile = await fetchUserProfileFromSupabase({ username: clean });
      if (!foundProfile) {
        showToast(`No cloud profile found for @${clean} yet.`);
        return false;
      }

      setCreatorProfile(foundProfile);
      try {
        localStorage.setItem(USER_PROFILE_ID_KEY, foundProfile.id);
        localStorage.setItem(CREATOR_PROFILE_STORAGE_KEY, JSON.stringify(foundProfile));
      } catch {
        // ignore
      }

      const cloudUserPosts = await fetchPostsByUser(
        foundProfile.id,
        foundProfile.username,
        foundProfile.id
      );
      if (cloudUserPosts.length > 0) {
        setVideos((prev) => {
          const map = new Map(cloudUserPosts.map((p) => [p.id, p]));
          const rest = prev.filter((v) => !map.has(v.id));
          return [...cloudUserPosts, ...rest];
        });
      }

      showToast(
        `Synced @${foundProfile.username} (${cloudUserPosts.length} ${
          cloudUserPosts.length === 1 ? 'post' : 'posts'
        } loaded)!`
      );
      return true;
    },
    [showToast]
  );

  // Filter videos based on current tab and selected tag (memoized for 60fps scroll & instant tab switching)
  const displayedVideos = useMemo(
    () => filterFeedVideos(videos, currentTab, selectedTag),
    [videos, currentTab, selectedTag]
  );
  const displayedVideosRef = useRef<VideoPost[]>(displayedVideos);
  useEffect(() => {
    displayedVideosRef.current = displayedVideos;
  }, [displayedVideos]);

  // Keep currently watched video aligned if cloud/offline hydration prepends new posts
  useEffect(() => {
    if (displayedVideos.length === 0) return;

    if (!expectedVideoIdRef.current) {
      expectedVideoIdRef.current =
        displayedVideos[activeIndex]?.id || displayedVideos[0]?.id || '';
      return;
    }

    const currentAtIdx = displayedVideos[activeIndex];
    if (currentAtIdx?.id === expectedVideoIdRef.current) {
      return;
    }

    const targetIdx = displayedVideos.findIndex((v) => v.id === expectedVideoIdRef.current);
    if (targetIdx >= 0) {
      needsScrollSyncRef.current = true;
      setActiveIndex(targetIdx);
    } else {
      expectedVideoIdRef.current =
        displayedVideos[activeIndex]?.id || displayedVideos[0]?.id || '';
    }
  }, [displayedVideos, activeIndex]);

  // Snap scroll position cleanly to restored video index on mount or return to feed
  useEffect(() => {
    if (!needsScrollSyncRef.current) return;
    const el = containerRef.current;
    if (!el || el.clientHeight <= 0 || displayedVideos.length === 0) return;

    needsScrollSyncRef.current = false;
    const safeIdx = Math.max(0, Math.min(displayedVideos.length - 1, activeIndex));
    el.scrollTop = safeIdx * el.clientHeight;
  }, [activeIndex, displayedVideos.length, currentTab]);

  // Switch dynamically to TikTok Live Stream view (non-blocking transition)
  const handleOpenLive = useCallback(() => {
    startTransition(() => {
      setSelectedTag(null);
      setCurrentTab('live');
    });
    showToast('Switched to TikTok-style LIVE Stream');
  }, [showToast]);

  // Switch dynamically to MOVIX Download Hub (non-blocking transition)
  const handleOpenDownloads = useCallback(() => {
    startTransition(() => {
      setSelectedTag(null);
      setCurrentTab('downloads');
    });
    showToast('Opened MOVIX Hub');
  }, [showToast]);

  // Scroll to specific index
  const scrollToIndex = useCallback(
    (index: number) => {
      if (!containerRef.current) return;
      const targetIndex = Math.max(0, Math.min(displayedVideos.length - 1, index));
      expectedVideoIdRef.current = displayedVideos[targetIndex]?.id || '';
      const targetY = targetIndex * containerRef.current.clientHeight;
      containerRef.current.scrollTo({
        top: targetY,
        behavior: 'smooth',
      });
      setActiveIndex(targetIndex);
    },
    [displayedVideos]
  );

  // Track active index on scroll (rAF throttled) & auto-hide Live Stories bar when scrolling down
  const handleScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = containerRef.current;
      if (!el) return;
      const { scrollTop, clientHeight } = el;
      if (clientHeight === 0) return;

      if (scrollTop > lastFeedScrollTopRef.current + 6) {
        setIsStoriesBarOpen((prev) => (prev ? false : prev));
      }
      lastFeedScrollTopRef.current = scrollTop;

      const list = displayedVideosRef.current;
      const newIndex = Math.round(scrollTop / clientHeight);
      if (newIndex !== activeIndexRef.current && newIndex >= 0 && newIndex < list.length) {
        expectedVideoIdRef.current = list[newIndex]?.id || '';
        setActiveIndex(newIndex);
      }
    });
  }, []);

  const feedWindowStart = Math.max(0, activeIndex - 1);
  const feedWindowEnd = Math.min(displayedVideos.length - 1, activeIndex + 1);

  // Viewport IntersectionObserver on snap container to ensure only the visible reel plays
  useEffect(() => {
    const rootEl = containerRef.current;
    if (!rootEl || typeof IntersectionObserver === 'undefined' || displayedVideos.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;

        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const idxAttr = entry.target.getAttribute('data-reel-index');
          const parsedIdx = idxAttr !== null ? Number(idxAttr) : -1;
          if (!Number.isNaN(parsedIdx) && parsedIdx >= 0 && entry.intersectionRatio > bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestIdx = parsedIdx;
          }
        }

        if (bestIdx >= 0 && bestRatio >= 0.65 && bestIdx < displayedVideos.length) {
          expectedVideoIdRef.current = displayedVideos[bestIdx]?.id || '';
          setActiveIndex((prev) => (prev === bestIdx ? prev : bestIdx));
        }
      },
      {
        root: rootEl,
        threshold: [0.25, 0.65, 0.9],
      }
    );

    const cardNodes = rootEl.querySelectorAll('[data-reel-index]');
    cardNodes.forEach((node) => observer.observe(node));

    return () => {
      observer.disconnect();
    };
  }, [displayedVideos, currentTab, feedWindowStart]);

  // Memory Reaper: automatically revoke unused blob URLs & prune distant old feed items when scrolling down
  useEffect(() => {
    if (
      currentTab === 'live' ||
      currentTab === 'downloads' ||
      currentTab === 'templates' ||
      currentTab === 'games' ||
      currentTab === 'profile' ||
      currentTab === 'activity' ||
      currentTab === 'channel'
    ) {
      return;
    }

    const activePostId = displayedVideos[activeIndex]?.id;
    const nearbyIds = new Set(
      displayedVideos
        .slice(Math.max(0, activeIndex - 2), activeIndex + 3)
        .map((v) => v.id)
    );

    // 1) Re-hydrate offline blob URLs cleanly if user scrolled back up to an offline post whose blob was freed
    const idsNeedingHydration = Array.from(nearbyIds).filter((id) =>
      revokedOfflineIdsRef.current.has(id)
    );
    if (idsNeedingHydration.length > 0) {
      void Promise.all(idsNeedingHydration.map((id) => getOfflineMediaRecord(id))).then(
        (records) => {
          const validRecords = records.filter((r): r is NonNullable<typeof r> => Boolean(r));
          if (validRecords.length === 0) return;
          const recMap = new Map(validRecords.map((r) => [r.id, r]));
          validRecords.forEach((r) => revokedOfflineIdsRef.current.delete(r.id));
          setVideos((prev) =>
            prev.map((v) => {
              const rec = recMap.get(v.id);
              return rec ? hydratePostWithOfflineRecord(v, rec) : v;
            })
          );
        }
      );
    }

    // 2) Revoke unused blob: URLs and prune distant comment arrays & old scrolled-past items from RAM
    const timer = window.setTimeout(() => {
      let mutated = false;
      const maxKeepBehind = isRamSaverMode ? 6 : 14;
      const shouldTrimTop =
        currentTab === 'foryou' &&
        !selectedTag &&
        activeIndex > maxKeepBehind + 8 &&
        videosRef.current.length > 24;

      const updatedVideos = videosRef.current.map((v, vIdx) => {
        if (v.id === activePostId || nearbyIds.has(v.id)) {
          return v;
        }

        let nextPost = v;

        // Replace off-screen blob: URL with cloud URL and immediately revoke the blob URL
        const cloudUrl = getRegisteredCloudUrl(v.id);
        if (v.videoUrl?.startsWith('blob:')) {
          if (cloudUrl) {
            safeRevokeBlobUrl(v.videoUrl);
            mutated = true;
            nextPost = {
              ...nextPost,
              videoUrl: cloudUrl,
              posterUrl:
                nextPost.posterUrl?.startsWith('blob:') && nextPost.mediaType === 'image'
                  ? cloudUrl
                  : nextPost.posterUrl,
            };
          } else if (Math.abs(vIdx - activeIndex) >= (isRamSaverMode ? 3 : 6) && !v.isUserUploaded) {
            safeRevokeBlobUrl(v.videoUrl);
            revokedOfflineIdsRef.current.add(v.id);
            mutated = true;
          }
        }
        if (nextPost.sound?.audioUrl?.startsWith('blob:') && Math.abs(vIdx - activeIndex) >= 4) {
          safeRevokeBlobUrl(nextPost.sound.audioUrl);
          revokedOfflineIdsRef.current.add(v.id);
          mutated = true;
        }

        // Trim bulky in-memory comment lists on far off-screen items (keeps stats.comments intact)
        if (nextPost.commentsList.length > 0 && Math.abs(vIdx - activeIndex) >= 5) {
          mutated = true;
          nextPost = { ...nextPost, commentsList: [] };
        }

        return nextPost;
      });

      if (shouldTrimTop) {
        const pruneCutoff = activeIndex - maxKeepBehind;
        let droppedCount = 0;
        const pruned = updatedVideos.filter((v, idx) => {
          if (idx < pruneCutoff && !v.isUserUploaded && !v.isSaved) {
            revokeBlobsForPost(v.id);
            droppedCount += 1;
            return false;
          }
          return true;
        });

        if (droppedCount > 0) {
          setVideos(pruned);
          const nextIdx = Math.max(0, activeIndex - droppedCount);
          setActiveIndex(nextIdx);
          if (containerRef.current && containerRef.current.clientHeight > 0) {
            containerRef.current.scrollTop = nextIdx * containerRef.current.clientHeight;
          }
          return;
        }
      }

      if (mutated) {
        setVideos(updatedVideos);
      }

      const activeKeepIds = new Set<string>(updatedVideos.map((v) => v.id));
      liveStories.forEach((s) => activeKeepIds.add(s.id));
      directSnaps.forEach((d) => activeKeepIds.add(d.id));
      pruneOrphanedBlobs(activeKeepIds);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [activeIndex, currentTab, displayedVideos, isRamSaverMode, selectedTag, liveStories, directSnaps]);

  // Smooth touch + desktop mouse/wheel swipe gestures for collapsible Live Stories Bar
  const beginStoriesSwipe = useCallback(
    (clientY: number, clientX: number) => {
      if (currentTab !== 'foryou' && currentTab !== 'following') return;
      const stageRect = stageRef.current?.getBoundingClientRect();
      const fromTopZone = stageRect ? clientY - stageRect.top <= 145 : false;
      const atFeedTop = (containerRef.current?.scrollTop || 0) <= 6;
      if (!isStoriesBarOpen && !fromTopZone && !atFeedTop) return;

      storiesSwipeRef.current = {
        active: true,
        startY: clientY,
        startX: clientX,
        fromTopZone,
        atFeedTop,
        wasOpen: isStoriesBarOpen,
        engaged: false,
        lastDeltaY: 0,
      };
    },
    [currentTab, isStoriesBarOpen]
  );

  const moveStoriesSwipe = useCallback((clientY: number, clientX: number) => {
    const swipe = storiesSwipeRef.current;
    if (!swipe || !swipe.active) return;

    const dy = clientY - swipe.startY;
    const dx = clientX - swipe.startX;
    if (!swipe.engaged && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
      storiesSwipeRef.current = null;
      setStoriesDragOffsetPx(null);
      return;
    }

    if (!swipe.wasOpen) {
      // Swipe DOWN from top area (or from top of feed) to pull Live Stories bar down
      if (dy > 10 && (swipe.fromTopZone || swipe.atFeedTop)) {
        swipe.engaged = true;
        const clamped = Math.min(112, dy);
        swipe.lastDeltaY = clamped;
        setStoriesDragOffsetPx(clamped);
      }
    } else {
      // Swipe UP while Live Stories bar is open to slide it back up & hide
      if (dy < -10) {
        swipe.engaged = true;
        const clamped = Math.max(-112, dy);
        swipe.lastDeltaY = clamped;
        setStoriesDragOffsetPx(clamped);
      }
    }
  }, []);

  const endStoriesSwipe = useCallback(() => {
    const swipe = storiesSwipeRef.current;
    if (!swipe) return;
    storiesSwipeRef.current = null;
    setStoriesDragOffsetPx(null);

    if (!swipe.engaged) return;

    if (!swipe.wasOpen) {
      if (swipe.lastDeltaY >= 34) {
        setIsStoriesBarOpen(true);
      }
    } else if (swipe.lastDeltaY <= -26) {
      setIsStoriesBarOpen(false);
    }
  }, []);

  useEffect(() => {
    const onWinMouseMove = (e: MouseEvent) => {
      if (!storiesSwipeRef.current?.active) return;
      moveStoriesSwipe(e.clientY, e.clientX);
    };
    const onWinMouseUp = () => {
      if (!storiesSwipeRef.current?.active) return;
      endStoriesSwipe();
    };
    window.addEventListener('mousemove', onWinMouseMove);
    window.addEventListener('mouseup', onWinMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWinMouseMove);
      window.removeEventListener('mouseup', onWinMouseUp);
    };
  }, [moveStoriesSwipe, endStoriesSwipe]);

  // Helper to get active actor info for activity logging & comments
  const getActiveActor = useCallback(
    () => ({
      actorId: currentUser?.id || creatorProfile.id,
      actorName: currentUser?.name || creatorProfile.name,
      actorUsername: currentUser?.username || creatorProfile.username,
      actorAvatar: currentUser?.avatar || creatorProfile.avatar,
    }),
    [currentUser, creatorProfile]
  );

  // Log engagement event to activity feed + Supabase
  const logActivity = useCallback(
    (
      targetVideo: VideoPost,
      type: ActivityEvent['type'],
      commentText?: string
    ) => {
      const actor = getActiveActor();
      void recordActivityEventInSupabase({
        postId: targetVideo.id,
        postTitle: targetVideo.title,
        postThumbnail:
          targetVideo.mediaType === 'image'
            ? targetVideo.videoUrl
            : targetVideo.posterUrl,
        postMediaType: targetVideo.mediaType,
        postOwnerId: targetVideo.userId,
        postOwnerUsername: targetVideo.creator.username,
        ...actor,
        type,
        commentText,
      }).then((created) => {
        setActivityEvents((prev) => [created, ...prev.filter((e) => e.id !== created.id)].slice(0, 200));
      });
    },
    [getActiveActor]
  );

  // Mark notifications/activity read
  const handleMarkActivityRead = useCallback(() => {
    const now = new Date().toISOString();
    setLastReadActivityAt(now);
    setActivityLastReadAt(now);
  }, []);

  // Like toggle (persists liked post IDs locally + updates likes_count globally in Supabase + logs activity)
  const handleLikeToggle = useCallback(
    (id: string) => {
      const targetVideo = videosRef.current.find((v) => v.id === id);
      if (!targetVideo) return;

      const willLike = !targetVideo.isLiked;
      const nextLikes = Math.max(
        0,
        willLike ? targetVideo.stats.likes + 1 : targetVideo.stats.likes - 1
      );

      const likedIds = getStoredLikedPostIds();
      if (willLike) {
        likedIds.add(id);
      } else {
        likedIds.delete(id);
      }
      saveStoredLikedPostIds(likedIds);

      setVideos((prev) =>
        prev.map((v) =>
          v.id === id
            ? {
                ...v,
                isLiked: willLike,
                stats: {
                  ...v.stats,
                  likes: nextLikes,
                },
              }
            : v
        )
      );

      void updatePostMetricsInSupabase(
        id,
        { likes: nextLikes },
        targetVideo.isSupabasePost
      );

      if (willLike) {
        logActivity(targetVideo, 'like');
      }
    },
    [logActivity]
  );

  // Global Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;

      if (e.key === 'ArrowDown' || e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setIsMuted((prev) => {
          const next = !prev;
          soundEngine.setMuted(next);
          showToast(next ? 'Muted' : 'Audio Unmuted');
          return next;
        });
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        const curVid = displayedVideos[activeIndex];
        if (curVid) {
          handleLikeToggle(curVid.id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, displayedVideos, scrollToIndex, showToast, handleLikeToggle]);

  // Stable mute handler for VideoCard memoization
  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  // Save/Bookmark toggle (persisted + logged)
  const handleSaveToggle = useCallback(
    (id: string) => {
      const targetVideo = videosRef.current.find((v) => v.id === id);
      if (!targetVideo) return;

      const willSave = !targetVideo.isSaved;
      const nextSaves = Math.max(
        0,
        willSave ? targetVideo.stats.saves + 1 : targetVideo.stats.saves - 1
      );

      const savedIds = getStoredSavedPostIds();
      if (willSave) {
        savedIds.add(id);
      } else {
        savedIds.delete(id);
      }
      saveStoredSavedPostIds(savedIds);

      setVideos((prev) =>
        prev.map((v) =>
          v.id === id
            ? {
                ...v,
                isSaved: willSave,
                stats: {
                  ...v.stats,
                  saves: nextSaves,
                },
              }
            : v
        )
      );

      showToast(
        willSave
          ? 'Saved to Profile Saved / Downloads (Offline Ready)!'
          : 'Removed from Saved Videos'
      );
      if (willSave) {
        void savePostForOffline(targetVideo, { sourceType: 'saved' });
        logActivity(targetVideo, 'save');
      }
      if (isOnline) {
        void updatePostMetricsInSupabase(
          id,
          { saves: nextSaves },
          targetVideo.isSupabasePost
        );
      }
    },
    [showToast, logActivity, isOnline]
  );

  const handleOpenSavedDownloadsOffline = useCallback(() => {
    setSelectedTag(null);
    setProfileInitialSubTab('saved');
    setCurrentTab('profile');
  }, []);

  // Track real-time views (+1 only when genuinely watched >= 3 seconds)
  const handleViewTracked = useCallback(
    (id: string) => {
      const targetVideo = videosRef.current.find((v) => v.id === id);
      if (!targetVideo) return;
      const nextViews = (targetVideo.stats.views || 0) + 1;

      setVideos((prev) =>
        prev.map((v) =>
          v.id === id
            ? {
                ...v,
                stats: {
                  ...v.stats,
                  views: nextViews,
                },
              }
            : v
        )
      );

      void updatePostMetricsInSupabase(
        id,
        { views: nextViews },
        targetVideo.isSupabasePost
      );
    },
    []
  );

  // Track real-time downloads + log creator activity
  const handleDownloadTracked = useCallback(
    (id: string) => {
      const targetVideo = videosRef.current.find((v) => v.id === id);
      if (!targetVideo) return;
      const nextDownloads = (targetVideo.stats.downloads || 0) + 1;

      setVideos((prev) =>
        prev.map((v) =>
          v.id === id
            ? {
                ...v,
                stats: {
                  ...v.stats,
                  downloads: nextDownloads,
                },
              }
            : v
        )
      );

      void updatePostMetricsInSupabase(
        id,
        { downloads: nextDownloads },
        targetVideo.isSupabasePost
      );
      logActivity(targetVideo, 'download');
    },
    [logActivity]
  );

  // Follow / Unfollow / Follow Back toggle (persisted in directional social graph + creator follower delta)
  const handleFollowToggle = useCallback(
    (username: string) => {
      const cleanTarget =
        normalizeCreatorUsername(username) || username.trim().replace(/^@+/, '').toLowerCase();
      if (!cleanTarget) return;

      const actor = getActiveActor();
      const actorClean = normalizeCreatorUsername(actor.actorUsername);
      if (actorClean && cleanTarget === actorClean) {
        showToast('You cannot follow your own profile');
        return;
      }

      const result = toggleFollowInSocialGraph(
        actor.actorUsername,
        cleanTarget,
        activityEvents
      );
      setFollowGraphVersion((prev) => prev + 1);

      setVideos((prev) =>
        prev.map((v) => {
          if (
            v.creator.username === username ||
            normalizeCreatorUsername(v.creator.username) === cleanTarget
          ) {
            return {
              ...v,
              creator: {
                ...v.creator,
                isFollowing: result.isFollowing,
              },
            };
          }
          return v;
        })
      );

      if (result.isFollowing) {
        const targetVideo = videosRef.current.find(
          (v) => normalizeCreatorUsername(v.creator.username) === cleanTarget
        );
        void recordActivityEventInSupabase({
          postId: targetVideo?.id || `follow-${cleanTarget}`,
          postTitle: targetVideo?.title || `Followed @${cleanTarget}`,
          postThumbnail:
            targetVideo?.mediaType === 'image'
              ? targetVideo.videoUrl
              : targetVideo?.posterUrl || '',
          postMediaType: targetVideo?.mediaType || 'video',
          postOwnerId: targetVideo?.userId || cleanTarget,
          postOwnerUsername: cleanTarget,
          ...actor,
          type: 'follow',
        }).then((created) => {
          setActivityEvents((prev) =>
            [created, ...prev.filter((e) => e.id !== created.id)].slice(0, 200)
          );
        });
        showToast(
          result.isMutualFriend
            ? `You and @${cleanTarget} are now Friends!`
            : `Followed @${cleanTarget}`
        );
      } else {
        showToast(`Unfollowed @${cleanTarget}`);
      }
    },
    [getActiveActor, showToast]
  );

  // Remove mutual friend cleanly from both sides of the local social graph
  const handleRemoveFriend = useCallback(
    (username: string) => {
      const cleanTarget =
        normalizeCreatorUsername(username) || username.trim().replace(/^@+/, '').toLowerCase();
      if (!cleanTarget) return;

      const actor = getActiveActor();
      removeFriendInSocialGraph(actor.actorUsername, cleanTarget, activityEventsRef.current);
      setFollowGraphVersion((prev) => prev + 1);

      setVideos((prev) =>
        prev.map((v) =>
          v.creator.username === username ||
          normalizeCreatorUsername(v.creator.username) === cleanTarget
            ? {
                ...v,
                creator: {
                  ...v.creator,
                  isFollowing: false,
                },
              }
            : v
        )
      );
      showToast(`Removed @${cleanTarget} from Friends`);
    },
    [getActiveActor, showToast]
  );

  const handleOpenCreatorProfile = useCallback((username: string) => {
    const clean = normalizeCreatorUsername(username) || username.trim().replace(/^@+/, '');
    if (!clean) return;
    setIsDirectSnapsOpen(false);
    setDmTargetPartner(null);
    setIsCreatorSearchOpen(false);
    setIsTrendsOpen(false);
    setCommentsVideo(null);
    setSelectedTag(null);
    setSelectedChannelUsername(clean);
    setCurrentTab('channel');
  }, []);

  const openDirectMessagesWith = useCallback((recipient?: DirectSnapRecipient) => {
    setIsCreatorSearchOpen(false);
    setIsTrendsOpen(false);
    setCommentsVideo(null);
    setDmTargetPartner(recipient || null);
    setIsDirectSnapsOpen(true);
  }, []);

  const handleMarkConversationSeen = useCallback((messageIds: string[]) => {
    if (messageIds.length === 0) return;
    const idSet = new Set(messageIds);
    setDirectSnaps((prev) =>
      prev.map((m) =>
        idSet.has(m.id) ? { ...m, isViewed: true, deliveryStatus: 'seen' as const } : m
      )
    );
    void markMessagesSeen(messageIds);
  }, []);

  const handleToggleMessageReaction = useCallback(
    (messageId: string, emoji: string) => {
      const reactor = currentUser?.username || creatorProfile.username;
      const reactorClean = normalizeCreatorUsername(reactor) || reactor;
      setDirectSnaps((prev) =>
        prev.map((msg) => {
          if (msg.id !== messageId) return msg;
          const next = { ...(msg.reactions || {}) };
          const list = Array.isArray(next[emoji]) ? [...next[emoji]] : [];
          const hasMine = list.some((u) => normalizeCreatorUsername(u) === reactorClean);
          const updatedList = hasMine
            ? list.filter((u) => normalizeCreatorUsername(u) !== reactorClean)
            : [...list, reactorClean];
          if (updatedList.length > 0) {
            next[emoji] = updatedList;
          } else {
            delete next[emoji];
          }
          return {
            ...msg,
            reactions: Object.keys(next).length > 0 ? next : undefined,
          };
        })
      );
      void toggleMessageReaction(messageId, emoji, reactor);
    },
    [currentUser?.username, creatorProfile.username]
  );

  const handleOpenComments = useCallback((vid: VideoPost) => {
    if (vid.commentsList.length === 0 && vid.stats.comments > 0) {
      const cachedComments = getStoredPostComments()[vid.id] || [];
      if (cachedComments.length > 0) {
        setCommentsVideo({ ...vid, commentsList: cachedComments });
        return;
      }
    }
    setCommentsVideo(vid);
  }, []);
  const handleOpenShare = useCallback((vid: VideoPost) => setShareVideo(vid), []);
  const handleHashtagClick = useCallback((tag: string) => setSelectedTag(tag), []);

  // Permanently delete a user's uploaded post across UI state, local cache, IndexedDB & Supabase
  const handleDeletePost = useCallback(
    async (postId: string) => {
      const target = videosRef.current.find((v) => v.id === postId);
      revokeBlobsForPost(postId);
      safeRevokeBlobUrl(target?.videoUrl);
      safeRevokeBlobUrl(target?.sound?.audioUrl);

      setVideos((prev) => prev.filter((v) => v.id !== postId));
      setActivityEvents((prev) => prev.filter((ev) => ev.postId !== postId));
      setCommentsVideo((prev) => (prev?.id === postId ? null : prev));
      setShareVideo((prev) => (prev?.id === postId ? null : prev));
      setActiveIndex((prev) => Math.max(0, prev > 0 ? prev - 1 : 0));

      await deletePostEverywhere({
        postId,
        mediaUrl: target?.videoUrl,
        audioUrl: target?.sound?.audioUrl,
        isSupabasePost: target?.isSupabasePost,
      });

      showToast('Post deleted permanently');
    },
    [showToast]
  );

  // Toggle "Allow Video Download & Sharing" on creator's own post in real-time
  const handleToggleAllowDownload = useCallback(
    async (postId: string, allowDownload: boolean) => {
      const target = videosRef.current.find((v) => v.id === postId);
      setVideos((prev) =>
        prev.map((v) => (v.id === postId ? { ...v, allowDownload } : v))
      );
      await updatePostAllowDownload(
        postId,
        target?.videoUrl,
        allowDownload,
        target?.isSupabasePost
      );
      showToast(
        allowDownload
          ? 'Downloads & Sharing enabled for this post'
          : 'Downloads, Screenshots & Screen Recording locked'
      );
    },
    [showToast]
  );

  // Stable UI modal & navigation callbacks for speed / React.memo effectiveness
  const handleOpenUpload = useCallback(() => setIsUploadOpen(true), []);
  const handleOpenTrends = useCallback(() => setIsTrendsOpen(true), []);
  const handleOpenProCamera = useCallback(() => setIsProCameraOpen(true), []);
  const handleOpenAdminPanel = useCallback(() => {
    if (!isMainAdminAccount(currentUser)) {
      showToast('Admin Dashboard is restricted to Main Admin only.');
      return;
    }
    refreshLiveUsers();
    setIsAdminPanelOpen(true);
  }, [currentUser, refreshLiveUsers, showToast]);
  const handleOpenCreatorSearch = useCallback(() => setIsCreatorSearchOpen(true), []);
  const handleOpenAuthLogin = useCallback(() => {
    setAuthMode('login');
    setIsAuthOpen(true);
  }, []);
  const handleOpenAuthRegister = useCallback(() => {
    setAuthMode('register');
    setIsAuthOpen(true);
  }, []);
  const handleOpenProfileTab = useCallback(() => {
    startTransition(() => {
      setSelectedTag(null);
      setProfileInitialSubTab('videos');
      setCurrentTab('profile');
    });
  }, []);
  const handleOpenActivityTab = useCallback(() => {
    startTransition(() => {
      setSelectedTag(null);
      setCurrentTab('activity');
    });
    handleMarkActivityRead();
  }, [handleMarkActivityRead]);
  const handleBackToFeed = useCallback(() => {
    needsScrollSyncRef.current = true;
    startTransition(() => {
      setSelectedTag(null);
      setCurrentTab('foryou');
    });
  }, []);

  // Add comment (real username + ISO timestamp + persistent DB/local sync + activity log)
  const handleAddComment = (text: string) => {
    if (!commentsVideo) return;
    const cleanText = sanitizeText(text, 500);
    if (!cleanText) return;
    const actor = getActiveActor();
    const nowIso = new Date().toISOString();

    const newComment: CommentItem = {
      id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      user: {
        name: sanitizeText(actor.actorName, 60) || actor.actorUsername,
        username: sanitizeUsername(actor.actorUsername) || actor.actorUsername,
        avatar: actor.actorAvatar,
        isCreator:
          currentUser?.role === 'creator' ||
          commentsVideo.userId === creatorProfile.id ||
          commentsVideo.creator.username === actor.actorUsername,
        isVerified: currentUser?.role === 'admin' || currentUser?.role === 'creator',
      },
      text: cleanText,
      timestamp: 'Just now',
      createdAt: nowIso,
      likes: 0,
      isLiked: false,
    };

    const nextCommentsList = [newComment, ...commentsVideo.commentsList];
    const nextCommentsCount = Math.max(
      commentsVideo.stats.comments + 1,
      nextCommentsList.length
    );

    setVideos((prev) =>
      prev.map((v) => {
        if (v.id === commentsVideo.id) {
          const updatedVideo: VideoPost = {
            ...v,
            stats: { ...v.stats, comments: nextCommentsCount },
            commentsList: nextCommentsList,
          };
          setCommentsVideo(updatedVideo);
          return updatedVideo;
        }
        return v;
      })
    );

    void createCommentInSupabase({
      postId: commentsVideo.id,
      userId: actor.actorId,
      comment: newComment,
      nextCommentsList,
      isSupabasePost: commentsVideo.isSupabasePost,
    });
    logActivity(commentsVideo, 'comment', cleanText);
  };

  // Like comment
  const handleLikeComment = (commentId: string) => {
    if (!commentsVideo) return;
    setVideos((prev) =>
      prev.map((v) => {
        if (v.id === commentsVideo.id) {
          const updatedComments = v.commentsList.map((c) => {
            if (c.id === commentId) {
              const willLike = !c.isLiked;
              return {
                ...c,
                isLiked: willLike,
                likes: willLike ? c.likes + 1 : c.likes - 1,
              };
            }
            return c;
          });
          const updatedVideo = { ...v, commentsList: updatedComments };
          setCommentsVideo(updatedVideo);
          return updatedVideo;
        }
        return v;
      })
    );
  };

  // Upload new post success
  const handleUploadSuccess = (newPost: VideoPost) => {
    expectedVideoIdRef.current = newPost.id;
    setVideos((prev) => [newPost, ...prev.filter((v) => v.id !== newPost.id)]);
    setSelectedTag(null);
    setCurrentTab('foryou');
    setActiveIndex(0);
    setIsMuted(false);
    soundEngine.setMuted(false);
    showToast(
      newPost.sound?.hasAttachedAudio
        ? `Published with "${newPost.sound.title}"!`
        : 'Published to global feed!'
    );

    // Increment video count for current user
    if (currentUser) {
      const updatedUsers = users.map((u) =>
        u.id === currentUser.id ? { ...u, videosCount: u.videosCount + 1 } : u
      );
      updateUsers(updatedUsers);
      updateCurrentUser({ ...currentUser, videosCount: currentUser.videosCount + 1 });
    }

    setTimeout(() => {
      scrollToIndex(0);
    }, 100);
  };

  // Reconcile optimistic instant upload with final Supabase cloud post silently in background
  const handleUploadCloudSynced = useCallback(
    (tempId: string, syncedPost: VideoPost) => {
      registerPostCloudUrl(syncedPost.id, syncedPost.videoUrl);
      if (expectedVideoIdRef.current === tempId) {
        expectedVideoIdRef.current = syncedPost.id;
      }
      const isCurrentlyActive =
        expectedVideoIdRef.current === tempId || expectedVideoIdRef.current === syncedPost.id;

      setVideos((prev) => {
        const withoutDupes = prev.filter((v) => v.id !== syncedPost.id || v.id === tempId);
        return withoutDupes.map((v) => {
          if (v.id !== tempId) return v;
          if (!isCurrentlyActive && v.videoUrl.startsWith('blob:') && syncedPost.videoUrl && !syncedPost.videoUrl.startsWith('blob:')) {
            safeRevokeBlobUrl(v.videoUrl);
            return {
              ...syncedPost,
              posterUrl: syncedPost.posterUrl || v.posterUrl,
            };
          }
          return {
            ...syncedPost,
            // Keep instant local blob URL while active; memory reaper revokes once scrolled away
            videoUrl: v.videoUrl.startsWith('blob:') ? v.videoUrl : syncedPost.videoUrl,
            posterUrl: v.posterUrl || syncedPost.posterUrl,
          };
        });
      });
    },
    []
  );

  // Quick Mobile Upload Handler (Gallery selection opens UploadModal with Song/Naat editor; Live Capture posts fast)
  const handleQuickGalleryUpload = useCallback(
    async (file: File, source?: 'live' | 'gallery') => {
      const check = validateSafeMediaFile(file);
      if (!check.valid) {
        showToast(
          check.reason || 'Security Alert: Only .mp4, .webm, .jpg, .png, .webp allowed.'
        );
        return;
      }
      if (source === 'gallery') {
        setPreselectedUploadFile(file);
        setIsUploadOpen(true);
        return;
      }
      if (source === 'live') {
        setEditorInitialFile(file);
        setIsEditorOpen(true);
        return;
      }
      const rateStatus = checkRateLimit('upload');
      if (!rateStatus.allowed) {
        showToast(
          `Anti-spam limit: Max 5 uploads per minute. Wait ${rateStatus.retryAfterSeconds}s.`
        );
        return;
      }
      recordRateLimitEvent('upload');
      try {
        const isImage = check.mediaType === 'image' || file.type.startsWith('image/');
        const mediaType: 'video' | 'image' = isImage ? 'image' : 'video';
        const localPreviewUrl = URL.createObjectURL(file);
        const isLive = source === 'live';
        const rawName = file.name
          ? sanitizeText(file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '), 80)
          : isImage
          ? 'Photo'
          : 'Video';
        const cleanTitle = isLive
          ? `Live Video (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
          : rawName
          ? rawName.charAt(0).toUpperCase() + rawName.slice(1)
          : isImage
          ? 'Photo'
          : 'Video';

        const captionText = isLive
          ? `${cleanTitle} 🎥 Recorded fresh with live mobile camera #liverecord #jattswag #vibereels`
          : isImage
          ? `${cleanTitle} 📸 Shared on Jatt VibeReels #photo #jattswag #vibereels`
          : `${cleanTitle} 🎬✨ Picked from device gallery #mobilegallery #jattswag #vibereels`;

        const authorName = currentUser?.name || creatorProfile.name;
        const authorUsername = currentUser?.username || creatorProfile.username;
        const authorAvatar = currentUser?.avatar || creatorProfile.avatar;
        const tempPostId = `reel-${isLive ? 'live' : 'gallery'}-${Date.now()}`;
        registerPostBlobUrl(tempPostId, localPreviewUrl);

        const optimisticPost: VideoPost = {
          id: tempPostId,
          title: cleanTitle,
          description: captionText,
          hashtags: isLive
            ? ['liverecord', 'camera', 'vibereels', 'jattstyle']
            : isImage
            ? ['photo', 'vibereels', 'jattstyle', 'trending']
            : ['mobilegallery', 'vibereels', 'jattstyle', 'trending'],
          videoUrl: localPreviewUrl,
          posterUrl: isImage ? localPreviewUrl : undefined,
          fallbackGradient: isLive
            ? 'from-rose-900/50 via-pink-900/40 to-black'
            : 'from-pink-900/40 via-purple-900/30 to-black',
          category: 'trending',
          userId: creatorProfile.id,
          mediaType,
          isUserUploaded: true,
          createdAt: new Date().toISOString(),
          creator: {
            name: authorName,
            username: authorUsername,
            avatar: authorAvatar,
            isVerified: currentUser?.role === 'admin',
            isFollowing: false,
            bio: currentUser?.bio || creatorProfile.bio,
          },
          sound: {
            title: isLive
              ? `Live Mic Audio - ${cleanTitle.slice(0, 24)}`
              : isImage
              ? `Photo Vibe - ${cleanTitle.slice(0, 24)}`
              : `Gallery Sound - ${cleanTitle.slice(0, 24)}`,
            artist: authorName,
            trackType: 'tokyo_drift',
          },
          stats: {
            views: 0,
            likes: 0,
            comments: 0,
            shares: 0,
            saves: 0,
            downloads: 0,
          },
          isLiked: false,
          isSaved: false,
          commentsList: [],
        };

        // 1. Instant local playback & feed publish (zero lag)
        saveLocalPostRecord(optimisticPost);
        expectedVideoIdRef.current = tempPostId;
        setVideos((prev) => [optimisticPost, ...prev.filter((v) => v.id !== tempPostId)]);
        setSelectedTag(null);
        setCurrentTab('foryou');
        setActiveIndex(0);
        setIsMuted(false);
        soundEngine.setMuted(false);

        if (currentUser) {
          const updatedUsers = users.map((u) =>
            u.id === currentUser.id ? { ...u, videosCount: u.videosCount + 1 } : u
          );
          updateUsers(updatedUsers);
          updateCurrentUser({ ...currentUser, videosCount: currentUser.videosCount + 1 });
        }

        setTimeout(() => {
          if (containerRef.current) {
            containerRef.current.scrollTo({
              top: 0,
              behavior: 'smooth',
            });
          }
        }, 40);

        showToast(
          isLive
            ? 'Playing instant live recording!'
            : `Playing instant ${isImage ? 'photo' : 'video'} in For You feed!`
        );

        // 2. Background upload & cloud sync (does not block UI or playback)
        void (async () => {
          try {
            const uploadFile = isImage ? await compressImageFile(file, 1080, 0.8) : file;
            const isDeviceOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
            const uploadedUrl = isDeviceOnline
              ? await uploadMediaToReelsBucket(uploadFile, 'posts', uploadFile.name)
              : null;
            let finalMediaUrl = uploadedUrl || localPreviewUrl;
            if (!uploadedUrl) {
              const persistentDataUrl = await fileToPersistentDataUrl(uploadFile);
              if (persistentDataUrl) {
                finalMediaUrl = persistentDataUrl;
              }
            }

            const supabasePost = await createGlobalPostInSupabase({
              userId: creatorProfile.id,
              username: authorUsername,
              displayName: authorName,
              avatarUrl: authorAvatar,
              mediaUrl: finalMediaUrl,
              mediaType,
              caption: captionText,
            });

            const finalSyncedPost: VideoPost = supabasePost || {
              ...optimisticPost,
              videoUrl: finalMediaUrl,
              posterUrl: isImage ? finalMediaUrl : optimisticPost.posterUrl,
            };

            saveLocalPostRecord(finalSyncedPost);
            await savePostForOffline(finalSyncedPost, {
              mediaBlob: uploadFile,
              sourceType: 'uploaded',
              skipRemoteFetch: true,
            });
            handleUploadCloudSynced(tempPostId, finalSyncedPost);
          } catch (syncErr) {
            console.warn('Background quick upload sync warning:', syncErr);
          }
        })();
      } catch (err) {
        console.error('Failed to process uploaded media:', err);
        showToast('Could not upload the selected media file.');
      }
    },
    [
      currentUser,
      creatorProfile,
      users,
      updateUsers,
      updateCurrentUser,
      showToast,
      handleUploadCloudSynced,
    ]
  );

  // User Management Handlers (Admin Panel)
  const handleUpdateUserRole = (userId: string, newRole: UserRole) => {
    const updated = users.map((u) => (u.id === userId ? { ...u, role: newRole } : u));
    updateUsers(updated);
    if (currentUser?.id === userId) {
      updateCurrentUser({ ...currentUser, role: newRole });
    }
  };

  const handleToggleUserStatus = (userId: string) => {
    const updated = users.map((u) => {
      if (u.id === userId) {
        const nextStatus: UserStatus = u.status === 'active' ? 'suspended' : 'active';
        return { ...u, status: nextStatus };
      }
      return u;
    });
    updateUsers(updated);
  };

  const handleDeleteUser = (userId: string) => {
    const updated = users.filter((u) => u.id !== userId);
    updateUsers(updated);
  };

  const handleAddNewUser = (newUser: UserAccount) => {
    const updated = [newUser, ...users];
    updateUsers(updated);
  };

  const handleLoginSuccess = (user: UserAccount) => {
    touchSessionActivity();
    updateCurrentUser(user);
    void handleSyncProfileByUsername(user.username).then((synced) => {
      if (!synced) {
        const nextProfile: CreatorProfileData = {
          ...creatorProfile,
          name: user.name,
          username: user.username,
          avatar: user.avatar || creatorProfile.avatar,
          bio: user.bio || creatorProfile.bio,
          bioLink: sanitizeBioLinkUrl(user.bioLink || creatorProfile.bioLink || ''),
        };
        handleUpdateCreatorProfile(nextProfile);
      }
    });
    showToast(`Welcome back, @${user.username}! (${user.role.toUpperCase()})`);
  };

  const handleLogout = () => {
    clearSessionActivity();
    setIsAdminPanelOpen(false);
    setIsAdminUnlocked(false);
    updateCurrentUser(null);
    showToast('You have logged out');
  };

  const savedCount = useMemo(() => videos.filter((v) => v.isSaved).length, [videos]);
  const unreadActivityCount = useMemo(() => {
    if (!lastReadActivityAt) return activityEvents.length;
    const cutoff = new Date(lastReadActivityAt).getTime();
    return activityEvents.filter((ev) => new Date(ev.createdAt).getTime() > cutoff).length;
  }, [activityEvents, lastReadActivityAt]);

  const unreadDirectSnapsCount = useMemo(() => {
    const ownClean = normalizeCreatorUsername(creatorProfile.username);
    return directSnaps.filter((snap) => {
      if (snap.isViewed) return false;
      const recipClean = normalizeCreatorUsername(snap.recipientUsername);
      const isAddressedToMe =
        snap.recipientId === creatorProfile.id ||
        (Boolean(ownClean) && recipClean === ownClean);
      return isAddressedToMe;
    }).length;
  }, [directSnaps, creatorProfile.id, creatorProfile.username]);

  const currentActiveVideo = displayedVideos[activeIndex];

  // Continuously save active tab, filters, channel & current video ID in localStorage + sessionStorage
  const latestNavSnapshotRef = useRef({
    currentTab,
    selectedTag,
    selectedChannelUsername,
    activeVideoId: currentActiveVideo?.id || expectedVideoIdRef.current || '',
  });

  useEffect(() => {
    const resolvedVideoId =
      currentActiveVideo?.id ||
      expectedVideoIdRef.current ||
      latestNavSnapshotRef.current.activeVideoId ||
      '';
    latestNavSnapshotRef.current = {
      currentTab,
      selectedTag,
      selectedChannelUsername,
      activeVideoId: resolvedVideoId,
    };
    savePlaybackState({
      activeTab: currentTab,
      selectedTag,
      selectedChannelUsername,
      ...(resolvedVideoId ? { videoId: resolvedVideoId } : {}),
    });
  }, [currentTab, selectedTag, selectedChannelUsername, currentActiveVideo?.id]);

  useEffect(() => {
    const persistSnapshot = () => {
      const snap = latestNavSnapshotRef.current;
      savePlaybackState({
        activeTab: snap.currentTab,
        selectedTag: snap.selectedTag,
        selectedChannelUsername: snap.selectedChannelUsername,
        ...(snap.activeVideoId ? { videoId: snap.activeVideoId } : {}),
      });
    };

    const handleVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        persistSnapshot();
        pauseAndMuteAllActiveMedia('app-visibility');
      }
    };

    const handleBackground = () => {
      persistSnapshot();
      pauseAndMuteAllActiveMedia('app-background');
    };

    const unregisterMediaLifecycle = registerGlobalMediaLifecycleListeners();

    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('freeze', handleBackground as EventListener);
    window.addEventListener('pagehide', handleBackground);
    window.addEventListener('blur', handleBackground);
    window.addEventListener('beforeunload', handleBackground);
    return () => {
      unregisterMediaLifecycle();
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('freeze', handleBackground as EventListener);
      window.removeEventListener('pagehide', handleBackground);
      window.removeEventListener('blur', handleBackground);
      window.removeEventListener('beforeunload', handleBackground);
    };
  }, []);

  const socialEdges = useMemo(
    () => buildMergedSocialEdges(creatorProfile.username, activityEvents),
    [creatorProfile.username, activityEvents, followGraphVersion]
  );

  // Real-time total likes & following count for Creator Profile (memoized)
  const { totalProfileLikes, followingCount } = useMemo(() => {
    let likesSum = 0;
    let likedOthers = 0;
    const followedSet = new Set<string>();

    for (const v of videos) {
      const isMine =
        v.userId === creatorProfile.id ||
        v.isUserUploaded ||
        v.creator.username === creatorProfile.username;

      if (isMine) {
        likesSum += v.stats.likes;
      } else if (v.isLiked) {
        likedOthers += 1;
      }

      if (v.creator.isFollowing) {
        followedSet.add(normalizeCreatorUsername(v.creator.username) || v.creator.username);
      }
    }

    const graphFollowingCount = getFollowingList(creatorProfile.username, socialEdges).length;

    return {
      totalProfileLikes: likesSum + likedOthers,
      followingCount: Math.max(followedSet.size, graphFollowingCount),
    };
  }, [videos, creatorProfile.id, creatorProfile.username, socialEdges]);

  // Play video from Creator Profile grid in full-screen vertical feed
  const handlePlayVideoFromProfile = useCallback(
    (videoId: string) => {
      expectedVideoIdRef.current = videoId;
      needsScrollSyncRef.current = true;
      const targetIdx = videos.findIndex((v) => v.id === videoId);
      setSelectedTag(null);
      setCurrentTab('foryou');
      if (targetIdx >= 0) {
        setActiveIndex(targetIdx);
        setTimeout(() => {
          if (containerRef.current) {
            const targetY = targetIdx * containerRef.current.clientHeight;
            containerRef.current.scrollTo({ top: targetY, behavior: 'smooth' });
          }
        }, 60);
      }
    },
    [videos]
  );

  if (BRAND_CONFIG.enableRentalLock && (!licenseStatus.isValid || licenseStatus.phase === 'locked')) {
    return (
      <LicenseLockScreen
        licenseStatus={licenseStatus}
        onLicenseUpdated={(nextStatus) => {
          setLicenseStatus(nextStatus);
          showToast(`Unlocked for 30 days (Valid until ${nextStatus.expiryDateLabel})`);
        }}
        onRefreshRemoteStatus={refreshRemoteLicense}
      />
    );
  }

  return (
    <div className="jatt-app-shell flex flex-col h-[100dvh] w-full max-w-full overflow-x-hidden bg-neutral-950 text-white overflow-hidden select-none">
      {/* Top Bar with Registration, Login, Video Upload, Go Live & Admin Panel */}
      <TopBar
        currentUser={currentUser}
        videos={videos}
        ownProfile={creatorProfile}
        onSelectCreator={handleOpenCreatorProfile}
        onPlayVideo={handlePlayVideoFromProfile}
        onOpenLogin={handleOpenAuthLogin}
        onOpenRegister={handleOpenAuthRegister}
        onOpenUpload={handleOpenUpload}
        onOpenTrends={handleOpenTrends}
        onOpenLive={handleOpenLive}
        onOpenDownloads={handleOpenDownloads}
        onOpenProCamera={handleOpenProCamera}
        onOpenEditor={() => setIsEditorOpen(true)}
        onOpenAIStudio={() => setIsAIGeneratorOpen(true)}
        onOpenAdmin={handleOpenAdminPanel}
        onOpenProfile={handleOpenProfileTab}
        onOpenCreatorSearch={handleOpenCreatorSearch}
        onOpenActivity={handleOpenActivityTab}
        unreadActivityCount={unreadActivityCount}
        onOpenDirectSnaps={() => openDirectMessagesWith()}
        unreadDirectSnapsCount={unreadDirectSnapsCount}
        onLogout={handleLogout}
        onShowToast={showToast}
        currentTab={currentTab}
        feedControlsSide={feedControlsSide}
        onToggleFeedControlsSide={handleToggleFeedControlsSide}
      />

      {/* Offline Mode Connectivity Banner */}
      <OfflineBanner onOpenSavedOffline={handleOpenSavedDownloadsOffline} />

      {/* Non-Dismissible 3-Day Grace Period Billing Warning Banner */}
      {BRAND_CONFIG.enableRentalLock && (
        <GraceWarningBanner
          licenseStatus={licenseStatus}
          onOpenPayRent={() => setIsGracePaymentOpen(true)}
        />
      )}

      {/* Floating PWA Install App Banner (auto-hides when installed) */}
      <PWAInstallButton variant="banner" onShowToast={showToast} />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-60 bg-neutral-900/95 text-white px-4 py-2 rounded-full border border-neutral-700/80 shadow-xl text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-3 duration-150 [transform:translateZ(0)]">
          <Sparkles className="w-3.5 h-3.5 text-pink-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Body with Sidebar + Stage */}
      <div className="flex flex-1 min-h-0 pt-[calc(6.15rem+env(safe-area-inset-top))] lg:pt-13 overflow-hidden relative">
        {/* Desktop Navigation Sidebar */}
        <SidebarDesktop
          currentTab={currentTab}
          onSelectTab={(tab) => {
            expectedVideoIdRef.current = '';
            setSelectedTag(null);
            if (tab === 'profile') setProfileInitialSubTab('videos');
            setCurrentTab(tab);
            setActiveIndex(0);
          }}
          onOpenUpload={handleOpenUpload}
          onOpenTrends={handleOpenTrends}
          onOpenCreatorSearch={handleOpenCreatorSearch}
          onOpenLive={handleOpenLive}
          onOpenProCamera={handleOpenProCamera}
          onOpenEditor={() => setIsEditorOpen(true)}
          onOpenAIStudio={() => setIsAIGeneratorOpen(true)}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          savedCount={savedCount}
          unreadActivityCount={unreadActivityCount}
          onOpenDirectSnaps={() => openDirectMessagesWith()}
          unreadDirectSnapsCount={unreadDirectSnapsCount}
          currentUser={currentUser}
          onOpenAdmin={handleOpenAdminPanel}
          onOpenLogin={handleOpenAuthLogin}
        />

        {/* Main Snap Scrolling Stage OR TikTok Live Stream View OR Download Hub */}
        <main className="flex-1 h-full flex flex-col items-center justify-center relative overflow-hidden">
          {/* Mobile Navigation Controls */}
          <MobileNavigation
            currentTab={currentTab}
            onSelectTab={(tab) => {
              expectedVideoIdRef.current = '';
              startTransition(() => {
                setSelectedTag(null);
                setCurrentTab(tab);
                setActiveIndex(0);
                setIsMobileBottomNavOpen(false);
              });
              if (tab === 'activity') {
                handleMarkActivityRead();
              }
            }}
            onOpenUpload={handleOpenUpload}
            onOpenTrends={() => {
              setIsMobileBottomNavOpen(false);
              handleOpenTrends();
            }}
            onOpenCreatorSearch={handleOpenCreatorSearch}
            videos={videos}
            ownProfile={creatorProfile}
            onSelectCreator={handleOpenCreatorProfile}
            onPlayVideo={handlePlayVideoFromProfile}
            onOpenLive={handleOpenLive}
            onOpenProCamera={handleOpenProCamera}
            onOpenEditor={() => setIsEditorOpen(true)}
            onOpenAIStudio={() => setIsAIGeneratorOpen(true)}
            onQuickVideoUpload={handleQuickGalleryUpload}
            savedCount={savedCount}
            unreadActivityCount={unreadActivityCount}
            onOpenDirectSnaps={() => openDirectMessagesWith()}
            unreadDirectSnapsCount={unreadDirectSnapsCount}
            currentUser={currentUser}
            creatorAvatar={creatorProfile.avatar}
            onOpenLogin={handleOpenAuthLogin}
            onOpenRegister={handleOpenAuthRegister}
            onOpenAdmin={handleOpenAdminPanel}
            onLogout={handleLogout}
            onShowToast={showToast}
            isBottomNavOpen={isMobileBottomNavOpen}
            onToggleBottomNav={() => setIsMobileBottomNavOpen((prev) => !prev)}
            feedControlsSide={feedControlsSide}
            onToggleFeedControlsSide={handleToggleFeedControlsSide}
          />


          {currentTab === 'live' ? (
            /* DYNAMIC TIKTOK-STYLE LIVE STREAM LAYOUT IN MAIN VIEW */
            <Suspense fallback={<LazyTabFallback />}>
              <LiveStreamMainView
                currentUser={currentUser}
                onSelectTab={(tab) => {
                  expectedVideoIdRef.current = '';
                  setSelectedTag(null);
                  setCurrentTab(tab);
                  setActiveIndex(0);
                }}
                onShowToast={showToast}
                isMuted={isMuted}
                onToggleMute={handleToggleMute}
              />
            </Suspense>
          ) : currentTab === 'downloads' ? (
            /* MOVIX (WORLDWIDE MOVIES, DRAMAS, SONGS, CLIPS & QURAN) */
            <Suspense fallback={<LazyTabFallback />}>
              <DownloadHub
                onBackToFeed={handleBackToFeed}
                onOpenSavedOffline={handleOpenSavedDownloadsOffline}
                onShowToast={showToast}
                isMuted={isMuted}
                onToggleMute={handleToggleMute}
                currentUser={currentUser}
              />
            </Suspense>
          ) : currentTab === 'templates' ? (
            /* CAPCUT-STYLE INTERACTIVE VIDEO & PHOTO TEMPLATES STUDIO */
            <Suspense fallback={<LazyTabFallback />}>
              <TemplatesStudioView
                currentUser={currentUser}
                creatorProfile={creatorProfile}
                onPostSuccess={handleUploadSuccess}
                onPostSynced={handleUploadCloudSynced}
                onBackToFeed={handleBackToFeed}
                onShowToast={showToast}
              />
            </Suspense>
          ) : currentTab === 'games' ? (
            /* BUILT-IN LUDO PRO BOARD GAME */
            <Suspense fallback={<LazyTabFallback />}>
              <LudoGameView
                onBackToFeed={handleBackToFeed}
                onShowToast={showToast}
              />
            </Suspense>
          ) : currentTab === 'profile' ? (
            /* TIKTOK-STYLE CREATOR PROFILE TAB */
            <Suspense fallback={<LazyTabFallback />}>
              <CreatorProfileView
                profile={creatorProfile}
                currentUser={currentUser}
                allUsers={users}
                socialEdges={socialEdges}
                onUpdateProfile={handleUpdateCreatorProfile}
                onSyncProfileByUsername={handleSyncProfileByUsername}
                videos={videos}
                activityEvents={activityEvents}
                unreadActivityCount={unreadActivityCount}
                onMarkActivityRead={handleMarkActivityRead}
                totalProfileLikes={totalProfileLikes}
                followingCount={followingCount}
                initialSubTab={profileInitialSubTab}
                onPlayVideo={handlePlayVideoFromProfile}
                onDeletePost={handleDeletePost}
                onOpenUpload={handleOpenUpload}
                onOpenPublicChannel={() => handleOpenCreatorProfile(creatorProfile.username)}
                onMessageCreator={openDirectMessagesWith}
                onToggleFollowUser={handleFollowToggle}
                onRemoveFriend={handleRemoveFriend}
                onOpenCreatorProfile={handleOpenCreatorProfile}
                isAdminUnlocked={isAdminUnlocked}
                onAdminUnlockSuccess={() => setIsAdminUnlocked(true)}
                onRefreshLiveUsers={refreshLiveUsers}
                onBackToFeed={handleBackToFeed}
                onShowToast={showToast}
              />
            </Suspense>
          ) : currentTab === 'channel' && selectedChannelUsername ? (
            /* TIKTOK-STYLE PUBLIC CREATOR CHANNEL PAGE */
            <Suspense fallback={<LazyTabFallback />}>
              <PublicCreatorProfileView
                username={selectedChannelUsername}
                videos={videos}
                ownProfile={creatorProfile}
                socialEdges={socialEdges}
                onBack={() => {
                  setSelectedChannelUsername(null);
                  setCurrentTab('foryou');
                }}
                onFollowToggle={handleFollowToggle}
                onRemoveFriend={handleRemoveFriend}
                onPlayVideo={handlePlayVideoFromProfile}
                onEditOwnProfile={() => {
                  setSelectedChannelUsername(null);
                  setCurrentTab('profile');
                }}
                onMessageCreator={openDirectMessagesWith}
                onShowToast={showToast}
              />
            </Suspense>
          ) : currentTab === 'activity' ? (
            /* CREATOR NOTIFICATIONS / ACTIVITY LOG & POST INSIGHTS */
            <Suspense fallback={<LazyTabFallback />}>
              <CreatorActivityView
                events={activityEvents}
                videos={videos}
                profile={creatorProfile}
                onPlayVideo={handlePlayVideoFromProfile}
                onMarkAllRead={handleMarkActivityRead}
                onBackToFeed={() => {
                  setSelectedTag(null);
                  setCurrentTab('foryou');
                }}
                onShowToast={showToast}
              />
            </Suspense>
          ) : (
            <>
              {/* Filter bar pill if tag is selected */}
              {selectedTag && (
                <div className="absolute top-12 sm:top-11 left-1/2 -translate-x-1/2 z-40 bg-neutral-900/95 px-3.5 py-1.5 rounded-full border border-pink-500/50 flex items-center gap-2 text-xs shadow-lg [transform:translateZ(0)]">

                  <span className="text-pink-400 font-bold">#{selectedTag}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedTag(null)}
                    className="text-neutral-400 hover:text-white font-bold ml-1"
                  >
                    × Clear
                  </button>
                </div>
              )}

              {/* Center Snap Reel Stage with collapsible swipeable 24-Hour Live Stories overlay */}
              <div
                ref={stageRef}
                onTouchStart={(e) => {
                  if (e.touches.length === 1) {
                    beginStoriesSwipe(e.touches[0].clientY, e.touches[0].clientX);
                  }
                }}
                onTouchMove={(e) => {
                  if (e.touches.length === 1) {
                    moveStoriesSwipe(e.touches[0].clientY, e.touches[0].clientX);
                  }
                }}
                onTouchEnd={() => endStoriesSwipe()}
                onTouchCancel={() => endStoriesSwipe()}
                onMouseDown={(e) => {
                  if (e.button !== 0 || (e.target as HTMLElement).closest('button, a, input')) return;
                  beginStoriesSwipe(e.clientY, e.clientX);
                }}
                onWheel={(e) => {
                  if (currentTab !== 'foryou' && currentTab !== 'following') return;
                  if (isStoriesBarOpen && e.deltaY > 18) {
                    setIsStoriesBarOpen(false);
                  } else if (
                    !isStoriesBarOpen &&
                    e.deltaY < -35 &&
                    (containerRef.current?.scrollTop || 0) <= 6
                  ) {
                    setIsStoriesBarOpen(true);
                  }
                }}
                className="relative w-full flex-1 min-h-0 max-w-5xl mx-auto bg-black flex flex-col overflow-hidden gpu-accelerated"
              >
                {(currentTab === 'foryou' || currentTab === 'following') && (
                  <LiveStoriesBar
                    stories={liveStories}
                    currentUserId={currentUser?.id || creatorProfile.id}
                    currentUsername={currentUser?.username || creatorProfile.username}
                    currentAvatar={currentUser?.avatar || creatorProfile.avatar}
                    isExpanded={isStoriesBarOpen}
                    onExpandedChange={setIsStoriesBarOpen}
                    externalDragOffsetPx={storiesDragOffsetPx}
                    onAddStory={() => {
                      setSnapReplyTarget(null);
                      setIsProCameraOpen(true);
                    }}
                    onStoryViewed={(storyId) => {
                      const viewerId = currentUser?.id || creatorProfile.id;
                      setLiveStories((prev) =>
                        prev.map((s) =>
                          s.id === storyId
                            ? {
                                ...s,
                                viewedByIds: Array.from(
                                  new Set([...(s.viewedByIds || []), viewerId])
                                ),
                              }
                            : s
                        )
                      );
                      void markLiveStoryViewed(storyId, viewerId);
                    }}
                    onDeleteStory={(storyId) => {
                      setLiveStories((prev) => prev.filter((s) => s.id !== storyId));
                      void deleteLiveStoryById(storyId);
                      showToast('Live Story deleted');
                    }}
                    onReplyWithSnap={(recipient) => {
                      setSnapReplyTarget(recipient);
                      setIsProCameraOpen(true);
                    }}
                    onOpenDirectSnaps={() => openDirectMessagesWith()}
                    unreadDirectSnapsCount={unreadDirectSnapsCount}
                  />
                )}

                {displayedVideos.length === 0 ? (
                  <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-center p-6 text-center">
                    <Compass className="w-12 h-12 text-pink-500/80 mb-3" />
                    <h3 className="text-base font-black text-white">
                      {currentTab === 'saved'
                        ? 'No saved reels yet'
                        : currentTab === 'following'
                        ? 'No followed creators yet'
                        : 'No reels posted yet — be the first!'}
                    </h3>
                    <p className="text-xs text-neutral-400 mt-1.5 max-w-sm">
                      {currentTab === 'saved'
                        ? 'Tap the bookmark icon on any reel to save it for offline playback.'
                        : currentTab === 'following'
                        ? 'Follow creators to see their latest vertical reels here.'
                        : 'Shoot a 4K/60fps reel in Pro Camera, upload from your phone gallery, or post a Live Story Snap.'}
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSnapReplyTarget(null);
                          setIsProCameraOpen(true);
                        }}
                        className="px-4 py-2.5 bg-gradient-to-r from-pink-600 to-amber-500 hover:brightness-110 text-white text-xs font-black rounded-xl flex items-center gap-1.5 shadow-lg shadow-pink-600/25 cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Open Pro Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenUpload}
                        className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-4 h-4 text-cyan-400" />
                        <span>Choose Gallery</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditorOpen(true)}
                        className="px-4 py-2.5 bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-200 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-purple-400" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenDownloads}
                        className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/40 text-cyan-300 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Film className="w-4 h-4" />
                        <span>MOVIX</span>
                      </button>
                      {currentTab !== 'foryou' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTag(null);
                            setCurrentTab('foryou');
                          }}
                          className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                        >
                          Back to For You
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    ref={containerRef}
                    onScroll={handleScroll}
                    className="flex-1 min-h-0 w-full snap-container gpu-accelerated overflow-y-scroll overflow-x-hidden overscroll-y-contain no-scrollbar [will-change:scroll-position]"
                  >
                    {/* Strict Virtualized Feed: keep max 3 cards mounted in DOM ([active-1 .. active+1]) */}
                    {feedWindowStart > 0 && (
                      <div
                        style={{ height: `${feedWindowStart * 100}%` }}
                        className="w-full shrink-0 pointer-events-none"
                        aria-hidden="true"
                      />
                    )}
                    {displayedVideos
                      .slice(feedWindowStart, feedWindowEnd + 1)
                      .map((video, offset) => {
                        const idx = feedWindowStart + offset;
                        const rel = getFollowRelationship(
                          creatorProfile.username,
                          video.creator.username,
                          socialEdges
                        );
                        return (
                          <VideoCard
                            key={video.id}
                            cardIndex={idx}
                            video={video}
                            isActive={idx === activeIndex}
                            isNext={idx === activeIndex + 1}
                            isNearViewport={true}
                            isMuted={isMuted}
                            currentUserId={creatorProfile.id}
                            currentUsername={creatorProfile.username}
                            isFollowingCreator={rel.isFollowing || video.creator.isFollowing}
                            isFollowerCreator={rel.isFollower}
                            isMutualFriend={rel.isMutualFriend}
                            controlsSide={feedControlsSide}
                            onSwapControlsSide={handleToggleFeedControlsSide}
                            isCleanScreenMode={isCleanScreenMode}
                            onToggleCleanScreenMode={handleToggleCleanScreenMode}
                            onToggleMute={handleToggleMute}
                            onLikeToggle={handleLikeToggle}
                            onSaveToggle={handleSaveToggle}
                            onFollowToggle={handleFollowToggle}
                            onOpenComments={handleOpenComments}
                            onOpenShare={handleOpenShare}
                            onViewTracked={handleViewTracked}
                            onDownloadTracked={handleDownloadTracked}
                            onDeletePost={handleDeletePost}
                            onToggleAllowDownload={handleToggleAllowDownload}
                            onHashtagClick={handleHashtagClick}
                            onOpenCreatorProfile={handleOpenCreatorProfile}
                            onMessageCreator={openDirectMessagesWith}
                            onShowToast={showToast}
                          />
                        );
                      })}
                    {feedWindowEnd < displayedVideos.length - 1 && (
                      <div
                        style={{
                          height: `${(displayedVideos.length - 1 - feedWindowEnd) * 100}%`,
                        }}
                        className="w-full shrink-0 pointer-events-none"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Desktop Flanking Navigation & Info Widgets (xl screens) */}
              <div className="hidden xl:flex flex-col gap-6 absolute right-8 top-1/2 -translate-y-1/2 z-30 [transform:translateZ(0)]">
                {/* Next / Previous Snap Buttons */}
                <div className="flex flex-col gap-2 p-1.5 bg-neutral-900/95 rounded-2xl border border-neutral-800">
                  <button
                    type="button"
                    disabled={activeIndex === 0}
                    onClick={() => scrollToIndex(activeIndex - 1)}
                    className="w-11 h-11 rounded-xl bg-neutral-800/80 hover:bg-neutral-700 disabled:opacity-40 disabled:hover:bg-neutral-800/80 text-white flex items-center justify-center transition-all group"
                    aria-label="Previous reel"
                    title="Previous (↑ or K)"
                  >
                    <ChevronUp className="w-5 h-5 group-hover:-translate-y-0.5 transition-transform" />
                  </button>
                  <div className="text-[10px] text-center font-bold text-neutral-400 tabular-nums">
                    {displayedVideos.length > 0 ? `${activeIndex + 1}/${displayedVideos.length}` : '0/0'}
                  </div>
                  <button
                    type="button"
                    disabled={activeIndex >= displayedVideos.length - 1}
                    onClick={() => scrollToIndex(activeIndex + 1)}
                    className="w-11 h-11 rounded-xl bg-neutral-800/80 hover:bg-neutral-700 disabled:opacity-40 disabled:hover:bg-neutral-800/80 text-white flex items-center justify-center transition-all group"
                    aria-label="Next reel"
                    title="Next (↓ or J)"
                  >
                    <ChevronDown className="w-5 h-5 group-hover:translate-y-0.5 transition-transform" />
                  </button>
                </div>

                {/* Current Reel Mini Card */}
                {currentActiveVideo && (
                  <div className="w-56 p-3.5 bg-neutral-900/95 rounded-2xl border border-neutral-800 text-xs space-y-2.5">
                    <div className="flex items-center gap-2">
                      <img
                        src={optimizeThumbnailUrl(currentActiveVideo.creator.avatar, 'grid', isRamSaverMode)}
                        alt={currentActiveVideo.creator.name}
                        loading="lazy"
                        decoding="async"
                        className="w-8 h-8 rounded-full object-cover bg-neutral-800 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate text-[11px]">
                          {currentActiveVideo.creator.name}
                        </p>
                        <p className="text-[10px] text-neutral-400 truncate">
                          @{currentActiveVideo.creator.username}
                        </p>
                      </div>
                    </div>
                    <div className="pt-1 border-t border-neutral-800/80 flex items-center gap-1.5 text-neutral-300">
                      <Music className="w-3.5 h-3.5 text-pink-400 shrink-0" />
                      <p className="text-[11px] font-medium truncate">
                        {currentActiveVideo.sound.title}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Lazy-Loaded Modals: Only fetched and mounted when opened */}
      {isAuthOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthOpen}
            onClose={() => setIsAuthOpen(false)}
            initialMode={authMode}
            onLoginSuccess={handleLoginSuccess}
            registeredUsers={users}
            onRegisterUser={(newUser) => {
              const deduped = users.filter(
                (u) =>
                  u.id !== newUser.id &&
                  u.username.toLowerCase() !== newUser.username.toLowerCase()
              );
              updateUsers([newUser, ...deduped]);
              showToast(`Registered successfully as @${newUser.username}!`);
            }}
            onUpgradeUserPassword={(userId, passwordHash) => {
              const upgraded = users.map((u) =>
                u.id === userId ? { ...u, passwordHash } : u
              );
              updateUsers(upgraded);
            }}
          />
        </Suspense>
      )}

      {isAdminPanelOpen && isMainAdminAccount(currentUser) && (
        <Suspense fallback={null}>
          <AdminPanel
            isOpen={isAdminPanelOpen}
            onClose={() => {
              setIsAdminPanelOpen(false);
              setIsAdminUnlocked(false);
            }}
            users={isAdminUnlocked ? users : []}
            currentUser={currentUser}
            isAdminUnlocked={isAdminUnlocked}
            onUnlockAdmin={() => setIsAdminUnlocked(true)}
            onLockAdmin={() => setIsAdminUnlocked(false)}
            onUpdateUserRole={handleUpdateUserRole}
            onToggleUserStatus={handleToggleUserStatus}
            onDeleteUser={handleDeleteUser}
            onAddNewUser={handleAddNewUser}
            onRefreshLiveUsers={refreshLiveUsers}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {commentsVideo && (
        <Suspense fallback={null}>
          <CommentsDrawer
            isOpen={Boolean(commentsVideo)}
            onClose={() => setCommentsVideo(null)}
            comments={commentsVideo.commentsList}
            onAddComment={handleAddComment}
            onLikeComment={handleLikeComment}
            activeUsername={currentUser?.username || creatorProfile.username}
            activeAvatar={currentUser?.avatar || creatorProfile.avatar}
            onOpenCreatorProfile={(uname) => handleOpenCreatorProfile(uname)}
          />
        </Suspense>
      )}

      {shareVideo && (
        <Suspense fallback={null}>
          <ShareModal
            isOpen={Boolean(shareVideo)}
            onClose={() => setShareVideo(null)}
            video={shareVideo}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {isUploadOpen && (
        <Suspense fallback={<LazyModalFallback />}>
          <UploadModal
            isOpen={isUploadOpen}
            onClose={() => {
              setIsUploadOpen(false);
              setPreselectedUploadFile(null);
            }}
            currentUser={currentUser}
            creatorProfile={creatorProfile}
            preselectedFile={preselectedUploadFile}
            onOpenInEditor={(fileToEdit) => {
              setIsUploadOpen(false);
              setPreselectedUploadFile(null);
              setEditorInitialFile(fileToEdit);
              setIsEditorOpen(true);
            }}
            onUploadSuccess={handleUploadSuccess}
            onUploadCloudSynced={handleUploadCloudSynced}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {isEditorOpen && (
        <Suspense fallback={<LazyModalFallback />}>
          <PhotoVideoEditorModal
            isOpen={isEditorOpen}
            onClose={() => {
              setIsEditorOpen(false);
              setEditorInitialFile(null);
            }}
            initialFile={editorInitialFile}
            currentUser={currentUser}
            creatorProfile={creatorProfile}
            onUploadSuccess={handleUploadSuccess}
            onUploadCloudSynced={handleUploadCloudSynced}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {isAIGeneratorOpen && (
        <Suspense fallback={<LazyModalFallback />}>
          <AIGeneratorModal
            isOpen={isAIGeneratorOpen}
            onClose={() => setIsAIGeneratorOpen(false)}
            onOpenInEditor={(file) => {
              setEditorInitialFile(file);
              setIsEditorOpen(true);
            }}
            onPostMedia={(file) => {
              setPreselectedUploadFile(file);
              setIsUploadOpen(true);
            }}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {isProCameraOpen && (
        <Suspense fallback={<LazyTabFallback />}>
          <ProCameraModal
            isOpen={isProCameraOpen}
            onClose={() => {
              setIsProCameraOpen(false);
              setSnapReplyTarget(null);
            }}
            currentUser={currentUser}
            creatorProfile={creatorProfile}
            directRecipients={directRecipients}
            initialSnapRecipient={snapReplyTarget}
            onPostLiveStory={(createdStory) => {
              setLiveStories((prev) => [
                createdStory,
                ...prev.filter((s) => s.id !== createdStory.id),
              ]);
              setCurrentTab('foryou');
            }}
            onDirectSnapSent={(sentSnap) => {
              setDirectSnaps((prev) => [
                sentSnap,
                ...prev.filter((m) => m.id !== sentSnap.id),
              ]);
            }}
            onRecordSuccess={(newPost) => {
              expectedVideoIdRef.current = newPost.id;
              setVideos((prev) => [newPost, ...prev.filter((v) => v.id !== newPost.id)]);
              setSelectedTag(null);
              setCurrentTab('foryou');
              setActiveIndex(0);
              setTimeout(() => scrollToIndex(0), 60);
            }}
            onRecordSynced={handleUploadCloudSynced}
            onCaptureToStudio={(capturedFile) => {
              setIsProCameraOpen(false);
              setSnapReplyTarget(null);
              setEditorInitialFile(capturedFile);
              setIsEditorOpen(true);
            }}
            onSwitchToUploadFile={() => setIsUploadOpen(true)}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {isDirectSnapsOpen && (
        <Suspense fallback={<LazyModalFallback />}>
          <DirectSnapsModal
            isOpen={isDirectSnapsOpen}
            onClose={() => {
              setIsDirectSnapsOpen(false);
              setDmTargetPartner(null);
            }}
            currentUserId={currentUser?.id || creatorProfile.id}
            currentUsername={currentUser?.username || creatorProfile.username}
            currentName={currentUser?.name || creatorProfile.name}
            currentAvatar={currentUser?.avatar || creatorProfile.avatar}
            snaps={directSnaps}
            recipients={directRecipients}
            initialPartner={dmTargetPartner}
            onMarkSnapViewed={(snapId) => {
              setDirectSnaps((prev) =>
                prev.map((m) =>
                  m.id === snapId ? { ...m, isViewed: true, deliveryStatus: 'seen' as const } : m
                )
              );
              void markDirectSnapViewed(snapId);
            }}
            onMarkConversationSeen={handleMarkConversationSeen}
            onToggleReaction={handleToggleMessageReaction}
            onOpenCreatorProfile={handleOpenCreatorProfile}
            onReplyWithCamera={(recipient) => {
              setIsDirectSnapsOpen(false);
              setDmTargetPartner(null);
              setSnapReplyTarget(recipient);
              setIsProCameraOpen(true);
            }}
            onSendTextMessage={async (recipient, text) => {
              const sent = await sendDirectSnap({
                sender: {
                  id: currentUser?.id || creatorProfile.id,
                  name: currentUser?.name || creatorProfile.name,
                  username: currentUser?.username || creatorProfile.username,
                  avatar: currentUser?.avatar || creatorProfile.avatar,
                },
                recipient,
                mediaBlob: null,
                fallbackMediaUrl: '',
                mediaType: 'video',
                textMessage: text,
              });
              setDirectSnaps((prev) => [sent, ...prev.filter((m) => m.id !== sent.id)]);
            }}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {isTrendsOpen && (
        <Suspense fallback={<LazyModalFallback />}>
          <TrendsDashboard
            isOpen={isTrendsOpen}
            onClose={() => setIsTrendsOpen(false)}
            videos={videos}
            onSelectReel={(videoIndex) => {
              setSelectedTag(null);
              setCurrentTab('foryou');
              setIsTrendsOpen(false);
              setTimeout(() => {
                scrollToIndex(videoIndex);
              }, 120);
            }}
            onSelectHashtag={(tag) => {
              setSelectedTag(tag);
              setIsTrendsOpen(false);
              setTimeout(() => {
                scrollToIndex(0);
              }, 120);
              showToast(`Filtered by #${tag}`);
            }}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {isLiveOpen && (
        <Suspense fallback={<LazyModalFallback />}>
          <LiveStreamModal
            isOpen={isLiveOpen}
            onClose={() => setIsLiveOpen(false)}
            currentUser={currentUser}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      {isCreatorSearchOpen && (
        <Suspense fallback={<LazyModalFallback />}>
          <CreatorDirectoryModal
            isOpen={isCreatorSearchOpen}
            onClose={() => setIsCreatorSearchOpen(false)}
            videos={videos}
            ownProfile={creatorProfile}
            socialEdges={socialEdges}
            onSelectCreator={handleOpenCreatorProfile}
            onPlayVideo={(vid) => {
              setIsCreatorSearchOpen(false);
              handlePlayVideoFromProfile(vid);
            }}
            onFollowToggle={handleFollowToggle}
            onMessageCreator={openDirectMessagesWith}
            onShowToast={showToast}
          />
        </Suspense>
      )}

      <EasyPaymentModal
        isOpen={isGracePaymentOpen}
        onClose={() => setIsGracePaymentOpen(false)}
        onShowToast={showToast}
        initialBrandName={BRAND_CONFIG.appName}
        onLicenseUpdated={(nextStatus) => setLicenseStatus(nextStatus)}
      />
    </div>
  );
}
