export type BananaButtonType = 'redeem' | 'redeem_temp' | 'redeem_hwid';

export interface BananaRedeemConfig {
  enabled: boolean;
  panelChannelId: string;
  panelGuildId: string;
  buttonType: BananaButtonType;
  watchGuildIds: string;
  watchChannelIds: string;
  customRegex: string;
  webhookUrl: string;
  allowBotMessages: boolean;
}

export interface BananaPanelButtons {
  redeem?: { customId: string; label: string };
  redeem_temp?: { customId: string; label: string };
  redeem_hwid?: { customId: string; label: string };
}

export interface BananaRedeemPanelInfo {
  guildId: string;
  channelId: string;
  channelName?: string;
  messageId: string;
  applicationId: string;
  botUsername?: string;
  buttons: BananaPanelButtons;
  discoveredAt: number;
}

export interface BananaRedeemHistoryItem {
  id: string;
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
  busy: boolean;
  queueLength: number;
  panel: BananaRedeemPanelInfo | null;
  triedCount: number;
  successCount: number;
  failedCount: number;
  lastError: string | null;
  history: BananaRedeemHistoryItem[];
}

interface BananaRedeemDeps {
  getToken: () => string;
  getSessionId: () => string | null;
  getSelfUserId: () => string | null;
  getHeaders: () => Record<string, string>;
  getConfig: () => BananaRedeemConfig;
  getFallbackWebhookUrl: () => string;
  updateConfig: (partial: Partial<BananaRedeemConfig>) => void;
  resolveChannelMeta: (channelId: string) => { channelName?: string; guildId?: string; guildName?: string };
  getKnownPanelCandidateChannels: () => Array<{ channelId: string; guildId?: string; name?: string; topic?: string }>;
  onLog: (level: 'info' | 'success' | 'warn' | 'error' | 'gateway', source: string, msg: string) => void;
  onStateChange: () => void;
}

interface PendingModalWaiter {
  nonce: string;
  applicationId: string;
  channelId: string;
  resolve: (modal: RawModalPayload) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

interface PendingOutcomeWaiter {
  nonce: string;
  applicationId: string;
  channelId: string;
  resolve: (replyText: string | null) => void;
  timer: NodeJS.Timeout;
}

interface RawModalComponentNode {
  type?: number;
  id?: number;
  custom_id?: string;
  label?: string;
  value?: string;
  component?: RawModalComponentNode;
  components?: RawModalComponentNode[];
}

interface RawModalPayload {
  id: string;
  custom_id: string;
  nonce?: string;
  channel_id?: string;
  application?: { id?: string; name?: string };
  components?: RawModalComponentNode[];
}

interface QueuedRedeemJob {
  code: string;
  buttonType: BananaButtonType;
  sourceType: 'auto' | 'manual' | 'command';
  authorUsername?: string;
  authorId?: string;
  channelId?: string;
  channelName?: string;
  guildId?: string;
  guildName?: string;
  messageSnippet?: string;
  resolve?: (item: BananaRedeemHistoryItem) => void;
  reject?: (err: Error) => void;
}

const DISCORD_API_BASE = 'https://discord.com/api/v9';
const DISCORD_EPOCH_MS = 1420070400000;

function parseIdList(raw: string): Set<string> {
  const out = new Set<string>();
  for (const part of (raw || '').split(/[\s,;]+/)) {
    const clean = part.replace(/[<#>]/g, '').trim();
    if (/^\d{15,22}$/.test(clean)) {
      out.add(clean);
    }
  }
  return out;
}

function isValidWebhook(url: string): boolean {
  return /^https:\/\/(canary\.|ptb\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_.-]+/i.test(
    (url || '').trim()
  );
}

function classifyButtonLabel(labelRaw: string, customIdRaw: string): BananaButtonType | null {
  const label = (labelRaw || '').toLowerCase().trim();
  const cid = (customIdRaw || '').toLowerCase().trim();

  if (label.includes('reset hwid') || (label.includes('hwid') && label.includes('redeem')) || cid.includes('hwid')) {
    if (label.includes('redeem') || cid.includes('redeem')) {
      return 'redeem_hwid';
    }
  }
  if (label.includes('temp code') || label.includes('temp') || cid.includes('temp')) {
    if (label.includes('redeem') || cid.includes('redeem')) {
      return 'redeem_temp';
    }
  }
  if (label === 'redeem code' || (label.includes('redeem') && label.includes('code') && !label.includes('temp') && !label.includes('hwid'))) {
    return 'redeem';
  }
  if (cid.includes('redeem') && !cid.includes('temp') && !cid.includes('hwid')) {
    return 'redeem';
  }
  return null;
}

function extractEmbedText(embeds: unknown): string {
  if (!Array.isArray(embeds) || embeds.length === 0) return '';
  const parts: string[] = [];
  for (const raw of embeds) {
    const e = raw as {
      title?: string;
      description?: string;
      fields?: Array<{ name?: string; value?: string }>;
      footer?: { text?: string };
    };
    if (e.title) parts.push(e.title);
    if (e.description) parts.push(e.description);
    if (Array.isArray(e.fields)) {
      for (const f of e.fields) {
        if (f?.name || f?.value) {
          parts.push(`${f.name || ''}: ${f.value || ''}`.trim());
        }
      }
    }
  }
  return parts.join('\n').trim();
}

export function extractCandidateCodes(text: string, customRegexRaw?: string): string[] {
  if (!text || !text.trim()) return [];

  // Strip URLs, Discord mentions, custom emojis, and timestamps so hashes/IDs inside links aren't picked up
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/<a?:[a-zA-Z0-9_]+:\d+>/g, ' ')
    .replace(/<[@#][!&]?\d+>/g, ' ')
    .replace(/<t:\d+(?::[a-zA-Z])?>/g, ' ');

  const found: string[] = [];
  const seen = new Set<string>();
  const pushCode = (candidate: string) => {
    const val = candidate.trim();
    if (!val) return;
    const norm = val.toLowerCase();
    if (seen.has(norm)) return;
    seen.add(norm);
    found.push(val);
  };

  // Optional user-configured regex
  if (customRegexRaw && customRegexRaw.trim()) {
    try {
      const re = new RegExp(customRegexRaw.trim(), 'g');
      let m: RegExpExecArray | null;
      while ((m = re.exec(cleaned)) !== null) {
        const val = (m[1] || m[0] || '').trim();
        if (val.length >= 4 && val.length <= 64) {
          pushCode(val);
        }
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    } catch {
      // ignore invalid regex from UI typing
    }
  }

  // Primary Banana Hub key pattern: 8-char hex tokens like "6064479b"
  // Require both a digit [0-9] and a hex letter [a-fA-F] to avoid plain English words or numeric IDs
  const hex8Re = /(?<![a-zA-Z0-9_-])([0-9a-fA-F]{8})(?![a-zA-Z0-9_-])/g;
  let hexMatch: RegExpExecArray | null;
  while ((hexMatch = hex8Re.exec(cleaned)) !== null) {
    const token = hexMatch[1];
    if (/[0-9]/.test(token) && /[a-fA-F]/.test(token)) {
      pushCode(token);
    }
  }

  // Contextual key drop: e.g. "key: 6064479b" or "code `ab12cd34ef`"
  const contextRe = /(?:code|key|redeem|banana)\s*[:=\-]?\s*`?([a-zA-Z0-9_-]{6,24})`?/gi;
  let ctxMatch: RegExpExecArray | null;
  while ((ctxMatch = contextRe.exec(cleaned)) !== null) {
    const token = ctxMatch[1];
    if (/[0-9]/.test(token) && /[a-zA-Z]/.test(token) && !/^(banana|redeem|script|member|roblox|discord|channel)$/i.test(token)) {
      pushCode(token);
    }
  }

  return found;
}

export class BananaRedeemService {
  private deps: BananaRedeemDeps;
  private panel: BananaRedeemPanelInfo | null = null;
  private triedCodes = new Set<string>();
  private queue: QueuedRedeemJob[] = [];
  private busy = false;
  private history: BananaRedeemHistoryItem[] = [];
  private lastError: string | null = null;
  private nonceSeq = 0;

  private pendingModals = new Map<string, PendingModalWaiter>();
  private pendingOutcomes = new Map<string, PendingOutcomeWaiter>();
  private activeSubmitNonce: string | null = null;

  constructor(deps: BananaRedeemDeps) {
    this.deps = deps;
  }

  private nextNonce(): string {
    this.nonceSeq = (this.nonceSeq + 1) & 0x3fffff;
    const ts = BigInt(Date.now() - DISCORD_EPOCH_MS);
    return ((ts << 22n) | BigInt(this.nonceSeq)).toString();
  }

  public getState(): BananaRedeemPublicState {
    const cfg = this.deps.getConfig();
    let successCount = 0;
    let failedCount = 0;
    for (const item of this.history) {
      if (item.status === 'success') successCount += 1;
      else if (item.status === 'failed') failedCount += 1;
    }
    return {
      enabled: cfg.enabled,
      busy: this.busy,
      queueLength: this.queue.length,
      panel: this.panel ? { ...this.panel, buttons: { ...this.panel.buttons } } : null,
      triedCount: this.triedCodes.size,
      successCount,
      failedCount,
      lastError: this.lastError,
      history: [...this.history],
    };
  }

  public clearHistory() {
    this.history = [];
    this.triedCodes.clear();
    this.lastError = null;
    this.deps.onStateChange();
  }

  private rememberTriedCode(code: string) {
    const norm = code.trim().toLowerCase();
    if (!norm) return;
    if (this.triedCodes.size >= 1000) {
      const oldest = this.triedCodes.values().next().value;
      if (oldest) this.triedCodes.delete(oldest);
    }
    this.triedCodes.add(norm);
  }

  private parsePanelMessage(
    msg: {
      id?: string;
      channel_id?: string;
      application_id?: string;
      author?: { id?: string; username?: string; bot?: boolean };
      embeds?: Array<{ title?: string; description?: string }>;
      components?: Array<{
        type?: number;
        components?: Array<{
          type?: number;
          custom_id?: string;
          label?: string;
        }>;
      }>;
    },
    guildId: string,
    channelId: string,
    channelName?: string
  ): BananaRedeemPanelInfo | null {
    if (!msg?.id || !Array.isArray(msg.components)) return null;

    const buttons: BananaPanelButtons = {};
    for (const row of msg.components) {
      if (!Array.isArray(row?.components)) continue;
      for (const comp of row.components) {
        if (comp?.type !== 2 || !comp.custom_id) continue;
        const kind = classifyButtonLabel(comp.label || '', comp.custom_id);
        if (kind && !buttons[kind]) {
          buttons[kind] = {
            customId: comp.custom_id,
            label: comp.label || kind,
          };
        }
      }
    }

    if (!buttons.redeem && !buttons.redeem_temp && !buttons.redeem_hwid) {
      return null;
    }

    const appId = msg.application_id || msg.author?.id || '';
    if (!appId) return null;

    return {
      guildId,
      channelId,
      channelName,
      messageId: msg.id,
      applicationId: appId,
      botUsername: msg.author?.username || 'BananaBot',
      buttons,
      discoveredAt: Date.now(),
    };
  }

  private async inspectChannelForPanel(channelId: string): Promise<BananaRedeemPanelInfo | null> {
    const token = this.deps.getToken();
    if (!token || !channelId) return null;

    const chRes = await fetch(`${DISCORD_API_BASE}/channels/${channelId}`, {
      method: 'GET',
      headers: this.deps.getHeaders(),
    }).catch(() => null);

    let guildId = '';
    let channelName: string | undefined;
    if (chRes && chRes.ok) {
      const ch = (await chRes.json()) as { id?: string; guild_id?: string; name?: string };
      guildId = ch.guild_id || '';
      channelName = ch.name;
    } else {
      const meta = this.deps.resolveChannelMeta(channelId);
      guildId = meta.guildId || '';
      channelName = meta.channelName;
    }

    const msgRes = await fetch(`${DISCORD_API_BASE}/channels/${channelId}/messages?limit=35`, {
      method: 'GET',
      headers: this.deps.getHeaders(),
    }).catch(() => null);

    if (!msgRes || !msgRes.ok) {
      return null;
    }

    const messages = (await msgRes.json()) as Array<{
      id?: string;
      channel_id?: string;
      application_id?: string;
      author?: { id?: string; username?: string; bot?: boolean };
      embeds?: Array<{ title?: string; description?: string }>;
      components?: Array<{
        type?: number;
        components?: Array<{ type?: number; custom_id?: string; label?: string }>;
      }>;
    }>;

    // Prefer messages with Banana embeds or BananaBot author
    const sorted = [...messages].sort((a, b) => {
      const aScore =
        ((a.author?.username || '').toLowerCase().includes('banana') ? 2 : 0) +
        (extractEmbedText(a.embeds).toLowerCase().includes('banana') ? 2 : 0);
      const bScore =
        ((b.author?.username || '').toLowerCase().includes('banana') ? 2 : 0) +
        (extractEmbedText(b.embeds).toLowerCase().includes('banana') ? 2 : 0);
      return bScore - aScore;
    });

    for (const m of sorted) {
      const parsed = this.parsePanelMessage(m, guildId, channelId, channelName);
      if (parsed) {
        return parsed;
      }
    }
    return null;
  }

  public async discoverPanel(targetIdRaw?: string): Promise<BananaRedeemPanelInfo> {
    const token = this.deps.getToken();
    if (!token) {
      throw new Error('Cần xác thực Discord Token trước khi dò #member-panel.');
    }

    const cfg = this.deps.getConfig();
    const cleaned = (targetIdRaw || '').replace(/[<#>]/g, '').trim();

    // 1. If explicit ID passed, test whether it's a channel first, or a guild containing #member-panel
    if (cleaned) {
      const asChannel = await this.inspectChannelForPanel(cleaned);
      if (asChannel) {
        this.panel = asChannel;
        this.lastError = null;
        this.deps.updateConfig({
          panelChannelId: asChannel.channelId,
          panelGuildId: asChannel.guildId,
        });
        this.deps.onLog(
          'success',
          'Banana',
          `Đã tìm thấy panel BananaBot tại #${asChannel.channelName || asChannel.channelId} (msg ${asChannel.messageId})`
        );
        this.deps.onStateChange();
        return asChannel;
      }

      // Check if cleaned is a Guild ID -> list channels and look for #member-panel / banana-panel:member
      const gChRes = await fetch(`${DISCORD_API_BASE}/guilds/${cleaned}/channels`, {
        method: 'GET',
        headers: this.deps.getHeaders(),
      }).catch(() => null);

      if (gChRes && gChRes.ok) {
        const channels = (await gChRes.json()) as Array<{
          id: string;
          name?: string;
          type?: number;
          topic?: string | null;
        }>;
        const prioritized = channels
          .filter((c) => c.type === 0 || c.type === 5)
          .sort((a, b) => {
            const aMatch =
              (a.topic || '').toLowerCase().includes('banana-panel:member') ||
              (a.name || '').toLowerCase().includes('member-panel')
                ? 1
                : 0;
            const bMatch =
              (b.topic || '').toLowerCase().includes('banana-panel:member') ||
              (b.name || '').toLowerCase().includes('member-panel')
                ? 1
                : 0;
            return bMatch - aMatch;
          })
          .filter(
            (c) =>
              (c.topic || '').toLowerCase().includes('banana-panel') ||
              (c.name || '').toLowerCase().includes('member-panel') ||
              (c.name || '').toLowerCase().includes('panel')
          );

        for (const ch of prioritized) {
          const found = await this.inspectChannelForPanel(ch.id);
          if (found) {
            this.panel = found;
            this.lastError = null;
            this.deps.updateConfig({
              panelChannelId: found.channelId,
              panelGuildId: found.guildId || cleaned,
            });
            this.deps.onLog(
              'success',
              'Banana',
              `Đã dò ra #${found.channelName || found.channelId} trong server ${cleaned}.`
            );
            this.deps.onStateChange();
            return found;
          }
        }
      }

      throw new Error(
        `Không tìm thấy nút Redeem Code của BananaBot trong ID ${cleaned}. Hãy dán đúng Channel ID của #member-panel hoặc Guild ID của server Banana Hub.`
      );
    }

    // 2. Try configured panelChannelId first
    if (cfg.panelChannelId.trim()) {
      const found = await this.inspectChannelForPanel(cfg.panelChannelId.trim());
      if (found) {
        this.panel = found;
        this.lastError = null;
        if (found.guildId && found.guildId !== cfg.panelGuildId) {
          this.deps.updateConfig({ panelGuildId: found.guildId });
        }
        this.deps.onStateChange();
        return found;
      }
    }

    // 3. Scan gateway-cached channels matching member-panel / banana-panel:member
    const candidates = this.deps.getKnownPanelCandidateChannels();
    for (const cand of candidates) {
      const found = await this.inspectChannelForPanel(cand.channelId);
      if (found) {
        this.panel = found;
        this.lastError = null;
        this.deps.updateConfig({
          panelChannelId: found.channelId,
          panelGuildId: found.guildId || cand.guildId || '',
        });
        this.deps.onLog(
          'success',
          'Banana',
          `Tự động dò thấy #${found.channelName || found.channelId} (BananaBot app ${found.applicationId}).`
        );
        this.deps.onStateChange();
        return found;
      }
    }

    throw new Error(
      'Chưa tìm thấy kênh #member-panel. Hãy copy Channel ID của #member-panel dán vào cấu hình rồi bấm Dò Panel.'
    );
  }

  public async handleMessageEvent(raw: unknown) {
    const msg = raw as {
      id?: string;
      channel_id?: string;
      guild_id?: string;
      content?: string;
      flags?: number;
      embeds?: unknown[];
      author?: { id?: string; username?: string; global_name?: string | null; bot?: boolean };
      interaction_metadata?: { id?: string; user?: { id?: string } };
      interaction?: { id?: string; user?: { id?: string } };
    };
    if (!msg?.channel_id) return;

    // 1. Check if this message is BananaBot's ephemeral / channel reply to our active redeem submission
    const isEphemeral = typeof msg.flags === 'number' && (msg.flags & 64) === 64;
    const replyText = [msg.content || '', extractEmbedText(msg.embeds)].filter(Boolean).join('\n').trim();
    if (replyText && this.pendingOutcomes.size > 0) {
      for (const [nonce, waiter] of this.pendingOutcomes.entries()) {
        const sameChannel = msg.channel_id === waiter.channelId;
        const fromTargetBot = msg.author?.id === waiter.applicationId;
        const matchesNonce = msg.interaction_metadata?.id === nonce || msg.interaction?.id === nonce;
        if (matchesNonce || (sameChannel && fromTargetBot && (isEphemeral || this.activeSubmitNonce === nonce))) {
          clearTimeout(waiter.timer);
          this.pendingOutcomes.delete(nonce);
          waiter.resolve(replyText);
          return;
        }
      }
    }

    // 2. Otherwise inspect for leaked/public redeem keys
    const cfg = this.deps.getConfig();
    if (!cfg.enabled) return;

    const selfId = this.deps.getSelfUserId();
    if (selfId && msg.author?.id === selfId) return;
    if (!cfg.allowBotMessages && msg.author?.bot) return;

    // Never auto-scrape inside #member-panel if it's from BananaBot itself
    if (this.panel && msg.channel_id === this.panel.channelId && msg.author?.id === this.panel.applicationId) {
      return;
    }

    // Filter watched guilds / channels if user set them
    const watchGuilds = parseIdList(cfg.watchGuildIds);
    if (watchGuilds.size > 0 && (!msg.guild_id || !watchGuilds.has(msg.guild_id))) {
      return;
    }
    const watchChannels = parseIdList(cfg.watchChannelIds);
    if (watchChannels.size > 0 && !watchChannels.has(msg.channel_id)) {
      return;
    }

    const fullText = [msg.content || '', extractEmbedText(msg.embeds)].filter(Boolean).join('\n');
    const candidates = extractCandidateCodes(fullText, cfg.customRegex);
    if (candidates.length === 0) return;

    const meta = this.deps.resolveChannelMeta(msg.channel_id);
    const authorName = msg.author?.global_name || msg.author?.username || 'unknown';

    for (const code of candidates) {
      const norm = code.toLowerCase();
      if (this.triedCodes.has(norm)) continue;
      this.rememberTriedCode(code);

      this.deps.onLog(
        'info',
        'Banana',
        `Phát hiện key "${code}" từ @${msg.author?.username || authorName} tại ${
          meta.channelName ? `#${meta.channelName}` : msg.channel_id
        } -> Đưa vào hàng đợi Redeem.`
      );

      this.enqueueJob({
        code,
        buttonType: cfg.buttonType || 'redeem',
        sourceType: 'auto',
        authorUsername: msg.author?.username || authorName,
        authorId: msg.author?.id,
        channelId: msg.channel_id,
        channelName: meta.channelName,
        guildId: msg.guild_id || meta.guildId,
        guildName: meta.guildName,
        messageSnippet: fullText.replace(/\s+/g, ' ').slice(0, 140),
      });
    }
  }

  public handleInteractionModalCreate(raw: unknown) {
    const modal = raw as RawModalPayload;
    if (!modal?.id || !modal?.custom_id) return;

    const nonce = modal.nonce || '';
    const appId = modal.application?.id || '';

    if (nonce && this.pendingModals.has(nonce)) {
      const waiter = this.pendingModals.get(nonce)!;
      clearTimeout(waiter.timer);
      this.pendingModals.delete(nonce);
      waiter.resolve(modal);
      return;
    }

    for (const [key, waiter] of this.pendingModals.entries()) {
      if (
        (appId && waiter.applicationId === appId) ||
        (modal.channel_id && waiter.channelId === modal.channel_id)
      ) {
        clearTimeout(waiter.timer);
        this.pendingModals.delete(key);
        waiter.resolve(modal);
        return;
      }
    }
  }

  public handleInteractionSuccess(raw: unknown) {
    const evt = raw as { nonce?: string };
    if (!evt?.nonce) return;
    // Let ephemeral MESSAGE_CREATE have 900ms to arrive before resolving outcome as silent success
    const waiter = this.pendingOutcomes.get(evt.nonce);
    if (waiter) {
      clearTimeout(waiter.timer);
      waiter.timer = setTimeout(() => {
        if (this.pendingOutcomes.has(evt.nonce!)) {
          this.pendingOutcomes.delete(evt.nonce!);
          waiter.resolve(null);
        }
      }, 1100);
    }
  }

  public handleInteractionFailure(raw: unknown) {
    const evt = raw as { nonce?: string; reason_code?: number; message?: string };
    if (!evt?.nonce) return;

    const modalWaiter = this.pendingModals.get(evt.nonce);
    if (modalWaiter) {
      clearTimeout(modalWaiter.timer);
      this.pendingModals.delete(evt.nonce);
      modalWaiter.reject(
        new Error(
          `Discord từ chối mở Modal (${evt.reason_code ?? 'unknown'}${evt.message ? `: ${evt.message}` : ''})`
        )
      );
      return;
    }

    const outWaiter = this.pendingOutcomes.get(evt.nonce);
    if (outWaiter) {
      clearTimeout(outWaiter.timer);
      this.pendingOutcomes.delete(evt.nonce);
      outWaiter.resolve(
        `Discord Interaction Failure (${evt.reason_code ?? 'unknown'}${evt.message ? `: ${evt.message}` : ''})`
      );
    }
  }

  public async redeemNow(params: {
    code: string;
    buttonType?: BananaButtonType;
    sourceType?: 'manual' | 'command';
    authorUsername?: string;
    channelId?: string;
  }): Promise<BananaRedeemHistoryItem> {
    const cleanCode = (params.code || '').trim().replace(/^`|`$/g, '');
    if (!cleanCode) {
      throw new Error('Vui lòng nhập mã code để redeem.');
    }
    const cfg = this.deps.getConfig();
    this.rememberTriedCode(cleanCode);
    const meta = params.channelId ? this.deps.resolveChannelMeta(params.channelId) : {};

    return new Promise<BananaRedeemHistoryItem>((resolve, reject) => {
      this.enqueueJob({
        code: cleanCode,
        buttonType: params.buttonType || cfg.buttonType || 'redeem',
        sourceType: params.sourceType || 'manual',
        authorUsername: params.authorUsername || 'Manual',
        channelId: params.channelId,
        channelName: meta.channelName,
        guildId: meta.guildId,
        guildName: meta.guildName,
        resolve,
        reject,
      });
    });
  }

  private enqueueJob(job: QueuedRedeemJob) {
    if (this.queue.length >= 25) {
      const err = new Error('Hàng đợi Banana Redeem đã đầy (25 code).');
      job.reject?.(err);
      return;
    }
    this.queue.push(job);
    this.deps.onStateChange();
    if (!this.busy) {
      this.drainQueue().catch(() => {});
    }
  }

  private async drainQueue() {
    if (this.busy) return;
    this.busy = true;
    this.deps.onStateChange();

    try {
      while (this.queue.length > 0) {
        const job = this.queue.shift()!;
        try {
          const item = await this.executeRedeemJob(job);
          job.resolve?.(item);
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          this.lastError = errMsg;
          const failItem: BananaRedeemHistoryItem = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            code: job.code,
            buttonType: job.buttonType,
            status: 'failed',
            sourceType: job.sourceType,
            authorUsername: job.authorUsername,
            authorId: job.authorId,
            channelId: job.channelId,
            channelName: job.channelName,
            guildId: job.guildId,
            guildName: job.guildName,
            messageSnippet: job.messageSnippet,
            botReply: errMsg,
            createdAt: Date.now(),
            finishedAt: Date.now(),
          };
          this.pushHistory(failItem);
          this.deps.onLog('error', 'Banana', `Redeem "${job.code}" lỗi: ${errMsg}`);
          job.reject?.(err instanceof Error ? err : new Error(errMsg));
        }

        if (this.queue.length > 0) {
          await new Promise((r) => setTimeout(r, 1600));
        }
      }
    } finally {
      this.busy = false;
      this.deps.onStateChange();
    }
  }

  private pushHistory(item: BananaRedeemHistoryItem) {
    this.history.unshift(item);
    if (this.history.length > 50) {
      this.history.length = 50;
    }
    this.deps.onStateChange();
  }

  private async postInteraction(payload: Record<string, unknown>): Promise<void> {
    const send = () =>
      fetch(`${DISCORD_API_BASE}/interactions`, {
        method: 'POST',
        headers: this.deps.getHeaders(),
        body: JSON.stringify(payload),
      });

    let res = await send();
    if (res.status === 429) {
      const body = (await res.json().catch(() => ({}))) as { retry_after?: number };
      const waitMs = Math.ceil(Math.max(1, body.retry_after || 1.5) * 1000) + 250;
      await new Promise((r) => setTimeout(r, waitMs));
      res = await send();
    }

    if (!res.ok && res.status !== 204) {
      const txt = await res.text().catch(() => '');
      if (res.status === 404 || res.status === 400) {
        // Panel message may have changed or rotated -> invalidate cache so next attempt re-discovers
        this.panel = null;
      }
      throw new Error(`Discord Interaction API (${res.status}): ${txt.slice(0, 140)}`);
    }
  }

  private buildModalSubmitComponents(modal: RawModalPayload, code: string): Array<Record<string, unknown>> {
    const rows = Array.isArray(modal.components) ? modal.components : [];
    for (const row of rows) {
      // Components V2 Label wrapper (type 18)
      if (row?.type === 18 && row.component?.type === 4 && row.component.custom_id) {
        return [
          {
            type: 18,
            ...(typeof row.id === 'number' ? { id: row.id } : {}),
            component: {
              type: 4,
              custom_id: row.component.custom_id,
              value: code,
            },
          },
        ];
      }
      // Classic ActionRow wrapper (type 1)
      if (Array.isArray(row?.components)) {
        for (const comp of row.components) {
          if (comp?.type === 4 && comp.custom_id) {
            return [
              {
                type: 1,
                components: [
                  {
                    type: 4,
                    custom_id: comp.custom_id,
                    value: code,
                  },
                ],
              },
            ];
          }
        }
      }
    }
    throw new Error('Modal của BananaBot không chứa ô nhập TextInput hợp lệ.');
  }

  private async executeRedeemJob(job: QueuedRedeemJob): Promise<BananaRedeemHistoryItem> {
    const token = this.deps.getToken();
    const sessionId = this.deps.getSessionId();
    if (!token || !sessionId) {
      throw new Error('Gateway chưa kết nối (thiếu session_id). Hãy Khởi chạy bot trước.');
    }

    if (!this.panel || Date.now() - this.panel.discoveredAt > 30 * 60 * 1000) {
      await this.discoverPanel(this.deps.getConfig().panelChannelId || undefined);
    }

    const panel = this.panel!;
    const button =
      panel.buttons[job.buttonType] ||
      panel.buttons.redeem ||
      panel.buttons.redeem_temp ||
      panel.buttons.redeem_hwid;

    if (!button) {
      throw new Error('Không tìm thấy nút Redeem Code trên panel BananaBot.');
    }

    const historyItem: BananaRedeemHistoryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: job.code,
      buttonType: job.buttonType,
      status: 'pending',
      sourceType: job.sourceType,
      authorUsername: job.authorUsername,
      authorId: job.authorId,
      channelId: job.channelId,
      channelName: job.channelName,
      guildId: job.guildId,
      guildName: job.guildName,
      messageSnippet: job.messageSnippet,
      botReply: 'Đang bấm nút Redeem Code...',
      createdAt: Date.now(),
    };
    this.pushHistory(historyItem);

    // 1. Click button (type: 3) and wait for INTERACTION_MODAL_CREATE
    const clickNonce = this.nextNonce();
    const modalPromise = new Promise<RawModalPayload>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingModals.delete(clickNonce);
        reject(new Error('Hết thời gian chờ BananaBot mở Modal nhập code (9s).'));
      }, 9000);
      this.pendingModals.set(clickNonce, {
        nonce: clickNonce,
        applicationId: panel.applicationId,
        channelId: panel.channelId,
        resolve,
        reject,
        timer,
      });
    });

    await this.postInteraction({
      type: 3,
      nonce: clickNonce,
      guild_id: panel.guildId || undefined,
      channel_id: panel.channelId,
      message_flags: 0,
      message_id: panel.messageId,
      application_id: panel.applicationId,
      session_id: sessionId,
      data: {
        component_type: 2,
        custom_id: button.customId,
      },
    });

    const modal = await modalPromise;
    historyItem.botReply = 'Đã mở Modal, đang gửi code...';
    this.deps.onStateChange();

    // 2. Submit modal (type: 5) and listen for ephemeral reply / interaction ack
    const submitNonce = this.nextNonce();
    this.activeSubmitNonce = submitNonce;
    const outcomePromise = new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingOutcomes.delete(submitNonce);
        resolve(null);
      }, 6500);
      this.pendingOutcomes.set(submitNonce, {
        nonce: submitNonce,
        applicationId: panel.applicationId,
        channelId: panel.channelId,
        resolve,
        timer,
      });
    });

    const modalComponents = this.buildModalSubmitComponents(modal, job.code);
    await this.postInteraction({
      type: 5,
      nonce: submitNonce,
      guild_id: panel.guildId || undefined,
      channel_id: panel.channelId,
      application_id: panel.applicationId,
      session_id: sessionId,
      data: {
        id: modal.id,
        custom_id: modal.custom_id,
        components: modalComponents,
      },
    });

    const reply = await outcomePromise;
    if (this.activeSubmitNonce === submitNonce) {
      this.activeSubmitNonce = null;
    }

    historyItem.finishedAt = Date.now();
    this.lastError = null;

    if (reply) {
      historyItem.botReply = reply;
      const lower = reply.toLowerCase();
      const looksFailed =
        lower.includes('invalid') ||
        lower.includes('expired') ||
        lower.includes('already') ||
        lower.includes('not found') ||
        lower.includes('does not exist') ||
        lower.includes("doesn't exist") ||
        lower.includes('used') ||
        lower.includes('claimed') ||
        lower.includes('failure') ||
        lower.includes('failed') ||
        lower.includes('error') ||
        lower.includes('không hợp lệ') ||
        lower.includes('đã được sử dụng') ||
        lower.includes('hết hạn');
      const looksSuccess =
        !looksFailed &&
        (lower.includes('success') ||
          lower.includes('redeemed') ||
          lower.includes('whitelist') ||
          lower.includes('granted') ||
          lower.includes('activated') ||
          lower.includes('thành công') ||
          lower.includes('key:'));

      historyItem.status = looksSuccess ? 'success' : looksFailed ? 'failed' : 'submitted';
    } else {
      historyItem.status = 'submitted';
      historyItem.botReply = 'Đã gửi Modal thành công (BananaBot không trả về nội dung ephemeral).';
    }

    const logLevel =
      historyItem.status === 'success'
        ? 'success'
        : historyItem.status === 'failed'
        ? 'warn'
        : 'info';
    this.deps.onLog(
      logLevel,
      'Banana',
      `[${button.label}] Code "${job.code}" -> ${historyItem.botReply.replace(/\s+/g, ' ').slice(0, 140)}`
    );
    this.deps.onStateChange();

    this.sendResultWebhook(historyItem).catch(() => {});
    return historyItem;
  }

  private async sendResultWebhook(item: BananaRedeemHistoryItem) {
    const cfg = this.deps.getConfig();
    const webhookUrl = (cfg.webhookUrl || this.deps.getFallbackWebhookUrl() || '').trim();
    if (!isValidWebhook(webhookUrl)) return;

    const statusTag =
      item.status === 'success'
        ? 'SUCCESS'
        : item.status === 'failed'
        ? 'FAILED'
        : 'SUBMITTED';

    const loc = item.channelName
      ? `#${item.channelName}${item.guildName ? ` · ${item.guildName}` : ''}`
      : item.channelId
      ? `<#${item.channelId}>`
      : 'Manual';

    const lines = [
      `**[Banana Auto-Redeem · ${statusTag}]** \`${item.code}\` (<t:${Math.floor((item.finishedAt || item.createdAt) / 1000)}:R>)`,
      item.authorUsername ? `**Nguồn:** @${item.authorUsername} · ${loc}` : `**Nguồn:** ${loc}`,
      `\`\`\`\n${item.botReply.replace(/```/g, '`\u200b``').slice(0, 1500)}\n\`\`\``,
    ];

    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Banana Auto-Redeem',
        content: lines.join('\n').slice(0, 1990),
      }),
    }).catch(() => {});
  }
}
