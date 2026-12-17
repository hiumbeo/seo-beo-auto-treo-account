export type DiscordStatus = 'online' | 'idle' | 'dnd' | 'invisible';

export interface ActivityConfig {
  applicationId: string;
  gameName: string;
  executableName: string;
  iconHash: string;
  details: string;
  state: string;
  largeImageKey: string;
  largeImageText: string;
  smallImageKey: string;
  smallImageText: string;
  partySize: number;
  partyMax: number;
  useParty: boolean;
  platform: 'desktop';
  status: DiscordStatus;
  autoStreakKeeper: boolean;
  autoQuestHeartbeat: boolean;
  sendScienceTelemetry: boolean;
  useHeadlessSession: boolean;
  autoStart: boolean;
  saveTokenLocally: boolean;
  robloxSyncMode: 'always_keep_streak' | 'mirror_only' | 'off';
  robloxShowAccountInState: boolean;
  voiceGuildId: string;
  voiceChannelId: string;
  voiceSelfMute: boolean;
  voiceSelfDeaf: boolean;
  autoJoinVoice: boolean;
  autoStreamImage: boolean;
  streamImageDataUrl: string;
  enableChatCommands: boolean;
  commandPrefix: string;
  questBoostRatio: number;
  questAutoBackToVN: boolean;
  snipeWebhookUrl: string;
  voiceWebhookUrl: string;
  bananaAutoRedeemEnabled: boolean;
  bananaPanelChannelId: string;
  bananaPanelGuildId: string;
  bananaButtonType: 'redeem' | 'redeem_temp' | 'redeem_hwid' | 'auto_first';
  bananaWatchGuildIds: string;
  bananaWatchChannelIds: string;
  bananaCustomRegex: string;
  bananaWebhookUrl: string;
  bananaAllowBotMessages: boolean;
  realkidAutoRedeemEnabled: boolean;
  realkidPanelChannelId: string;
  realkidPanelGuildId: string;
  realkidButtonCustomId: string;
  realkidWatchGuildIds: string;
  realkidWatchChannelIds: string;
  realkidCustomRegex: string;
}

export interface RobloxLivePresence {
  userPresenceType: 0 | 1 | 2 | 3;
  lastLocation: string;
  placeId: number | null;
  rootPlaceId: number | null;
  universeId: number | null;
  gameId: string | null;
  gameName: string | null;
  gameIconUrl: string | null;
  updatedAt: string;
}

export interface RobloxAccountPublic {
  userId: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  hasCookie: boolean;
  maskedCookie: string;
  presence: RobloxLivePresence | null;
}

export interface DiscordUserProfile {
  id: string;
  username: string;
  global_name: string | null;
  discriminator: string;
  avatar: string | null;
  banner: string | null;
}

export interface DetectableGame {
  id: string;
  name: string;
  icon?: string | null;
  icon_hash?: string | null;
  cover_image_hash?: string | null;
  executables: Array<{ name: string; os: string }>;
  themes?: string[];
}

export interface InventoryGameEntry {
  id: string;
  applicationId: string;
  gameName: string;
  iconHash: string | null;
  durationSeconds: number;
  streakDays: number;
  isLive: boolean;
  startedAt: string | null;
  expiresAt: string | null;
  rawTraits: Array<{ type: number; [key: string]: unknown }>;
}

export interface DiscordQuestItem {
  id: string;
  title: string;
  gameTitle: string;
  applicationId: string;
  enrolled: boolean;
  completed: boolean;
  expiresAt: string | null;
  targetSeconds: number;
  currentSeconds: number;
  taskType: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warn' | 'error' | 'gateway';
  source: string;
  message: string;
}

export interface VoiceStatePublic {
  connected: boolean;
  guildId: string;
  channelId: string;
  selfMute: boolean;
  selfDeaf: boolean;
  voiceSessionId: string | null;
  voiceEndpoint: string | null;
  streamActive: boolean;
  streamKey: string | null;
  streamEndpoint: string | null;
  lastPreviewSentAt: string | null;
  streamImageUrl: string;
}

export interface QuestRunnerPublicState {
  running: boolean;
  sweeping: boolean;
  currentRegion: string;
  activeCount: number;
  completedCount: number;
  statusMessage: string;
}

export interface BadgeSpoofPublicState {
  running: boolean;
  mode: 'played_count' | 'playtime_hours';
  processedGames: number;
  totalGames: number;
  hoursPerGame: number;
  totalHoursAdded: number;
  hasCookie: boolean;
  maskedCookie: string;
  statusMessage: string;
}

export interface SnipeAttachmentPublic {
  filename: string;
  contentType?: string;
  url: string;
  proxyUrl?: string;
  isImage: boolean;
  hasBufferedImage: boolean;
  imageRoute?: string;
}

export interface SnipedMessagePublic {
  id: string;
  channelId: string;
  channelName?: string;
  guildId?: string;
  guildName?: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string | null;
  content: string;
  stickers: string[];
  attachments: SnipeAttachmentPublic[];
  createdAt: number;
  deletedAt: number;
}

export interface VoiceRecordingClipPublic {
  id: string;
  channelId: string;
  channelName?: string;
  guildId?: string;
  guildName?: string;
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  sizeBytes: number;
  speakers: Array<{ id: string; label: string }>;
  webhookSent: boolean;
  webhookError?: string;
  audioRoute: string;
}

export interface VoiceRecorderPublicState {
  recording: boolean;
  status: 'idle' | 'connecting' | 'recording' | 'uploading';
  channelId: string;
  guildId: string;
  startedAt: number | null;
  elapsedSeconds: number;
  targetDurationSeconds: number;
  packetsCaptured: number;
  activeSpeakers: string[];
  estimatedBytes: number;
  lastError: string | null;
  recentRecordings: VoiceRecordingClipPublic[];
}

export type RedeemTargetId = 'banana' | 'realkid';
export type BananaButtonType = 'redeem' | 'redeem_temp' | 'redeem_hwid' | 'auto_first';

export interface DiscoveredPanelButton {
  customId: string;
  label: string;
  kind: BananaButtonType;
}

export interface DiscoveredSlashCommand {
  id: string;
  version: string;
  name: string;
  applicationId: string;
  optionName: string;
}

export interface BananaRedeemPanelInfo {
  target: RedeemTargetId;
  guildId: string;
  channelId: string;
  channelName?: string;
  messageId: string;
  applicationId: string;
  botUsername?: string;
  mode: 'button_modal' | 'slash_command';
  buttons: {
    redeem?: { customId: string; label: string };
    redeem_temp?: { customId: string; label: string };
    redeem_hwid?: { customId: string; label: string };
    auto_first?: { customId: string; label: string };
  };
  allButtons: DiscoveredPanelButton[];
  slashCommand?: DiscoveredSlashCommand;
  discoveredAt: number;
}

export interface BananaRedeemHistoryItem {
  id: string;
  target: RedeemTargetId;
  code: string;
  buttonType: BananaButtonType;
  status: 'pending' | 'success' | 'failed' | 'submitted';
  sourceType: 'auto' | 'manual' | 'command';
  authorUsername?: string;
  authorId?: string;
  channelId?: string;
  channelName?: string;
  guildId?: string;
  guildName?: string;
  messageSnippet?: string;
  botReply: string;
  createdAt: number;
  finishedAt?: number;
}

export interface BananaRedeemPublicState {
  enabled: boolean;
  realkidEnabled: boolean;
  busy: boolean;
  queueLength: number;
  panel: BananaRedeemPanelInfo | null;
  realkidPanel: BananaRedeemPanelInfo | null;
  triedCount: number;
  successCount: number;
  failedCount: number;
  realkidSuccessCount: number;
  realkidFailedCount: number;
  lastError: string | null;
  realkidLastError: string | null;
  history: BananaRedeemHistoryItem[];
}

export interface BotPublicState {
  connectionState: 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
  hasToken: boolean;
  maskedToken: string;
  user: DiscordUserProfile | null;
  sessionId: string | null;
  seq: number | null;
  heartbeatIntervalMs: number | null;
  lastHeartbeatAckAt: string | null;
  pingMs: number | null;
  activityActive: boolean;
  activityStartedAt: number | null;
  headlessSessionActive: boolean;
  config: ActivityConfig;
  inventoryEntries: InventoryGameEntry[];
  lastInventorySyncAt: string | null;
  quests: DiscordQuestItem[];
  lastQuestSyncAt: string | null;
  robloxAccount: RobloxAccountPublic | null;
  voice: VoiceStatePublic;
  questRunner: QuestRunnerPublicState;
  badgeSpoof: BadgeSpoofPublicState;
  logs: LogEntry[];
  snipedMessages: SnipedMessagePublic[];
  voiceRecorder: VoiceRecorderPublicState;
  bananaRedeem: BananaRedeemPublicState;
}
