export type RedeemTargetId = 'banana' | 'realkid';
export type BananaButtonType = 'redeem' | 'redeem_temp' | 'redeem_hwid' | 'auto_first';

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
  realkidEnabled: boolean;
  realkidPanelChannelId: string;
  realkidPanelGuildId: string;
  realkidButtonCustomId: string;
  realkidWatchGuildIds: string;
  realkidWatchChannelIds: string;
  realkidCustomRegex: string;
}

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

export interface BananaPanelButtons {
  redeem?: { customId: string; label: string };
  redeem_temp?: { customId: string; label: string };
  redeem_hwid?: { customId: string; label: string };
  auto_first?: { customId: string; label: string };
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
  buttons: BananaPanelButtons;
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
  target: RedeemTargetId;
  code: string;
  buttonType: BananaButtonType;
  customIdOverride?: string;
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
  if (
    label === 'redeem code' ||
    label === 'redeem' ||
    label.includes('redeem') ||
    cid.includes('redeem') ||
    label.includes('claim key') ||
    label.includes('enter key') ||
    label.includes('nhập key')
  ) {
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

function collectButtonsRecursive(nodes: unknown, out: Array<{ customId: string; label: string }>) {
  if (!Array.isArray(nodes)) return;
  for (const raw of nodes) {
    if (!raw || typeof raw !== 'object') continue;
    const node = raw as {
      type?: number;
      custom_id?: string;
      label?: string;
      components?: unknown[];
      accessory?: { type?: number; custom_id?: string; label?: string };
      component?: { type?: number; custom_id?: string; label?: string };
    };
    if (node.type === 2 && node.custom_id) {
      out.push({ customId: node.custom_id, label: node.label || node.custom_id });
    }
    if (node.accessory && node.accessory.type === 2 && node.accessory.custom_id) {
      out.push({
        customId: node.accessory.custom_id,
        label: node.accessory.label || node.accessory.custom_id,
      });
    }
    if (node.component && node.component.type === 2 && node.component.custom_id) {
      out.push({
        customId: node.component.custom_id,
        label: node.component.label || node.component.custom_id,
      });
    }
    if (Array.isArray(node.components)) {
      collectButtonsRecursive(node.components, out);
    }
  }
}

function stripNoise(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/<a?:[a-zA-Z0-9_]+:\d+>/g, ' ')
    .replace(/<[@#][!&]?\d+>/g, ' ')
    .replace(/<t:\d+(?::[a-zA-Z])?>/g, ' ');
}

export function extractBananaCodes(text: string, customRegexRaw?: string): string[] {
  if (!text || !text.trim()) return [];
  const cleaned = stripNoise(text);

  const found: string[] = [];
  const seen = new Set<string>();
  const pushCode = (candidate: string) => {
    const val = candidate.trim();
    if (!val) return;
    if (/^RK[A-Z0-9]*-/i.test(val)) return;
    const norm = val.toLowerCase();
    if (seen.has(norm)) return;
    seen.add(norm);
    found.push(val);
  };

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
      // ignore invalid regex
    }
  }

  // Banana Hub 8-char hex tokens like "6064479b"
  const hex8Re = /(?<![a-zA-Z0-9_-])([0-9a-fA-F]{8})(?![a-zA-Z0-9_-])/g;
  let hexMatch: RegExpExecArray | null;
  while ((hexMatch = hex8Re.exec(cleaned)) !== null) {
    const token = hexMatch[1];
    if (/[0-9]/.test(token) && /[a-fA-F]/.test(token)) {
      pushCode(token);
    }
  }

  // Contextual drop e.g. "key: 6064479b"
  const contextRe = /(?:code|key|redeem|banana)\s*[:=\-]?\s*`?([a-zA-Z0-9]{6,20})`?/gi;
  let ctxMatch: RegExpExecArray | null;
  while ((ctxMatch = contextRe.exec(cleaned)) !== null) {
    const token = ctxMatch[1];
    if (
      /[0-9]/.test(token) &&
      /[a-zA-Z]/.test(token) &&
      !/^(banana|redeem|script|member|roblox|discord|channel|realkid)$/i.test(token)
    ) {
      pushCode(token);
    }
  }

  return found;
}

export function extractRealKidCodes(text: string, customRegexRaw?: string): string[] {
  if (!text || !text.trim()) return [];
  const cleaned = stripNoise(text);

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

  if (customRegexRaw && customRegexRaw.trim()) {
    try {
      const re = new RegExp(customRegexRaw.trim(), 'g');
      let m: RegExpExecArray | null;
      while ((m = re.exec(cleaned)) !== null) {
        const val = (m[1] || m[0] || '').trim();
        if (val.length >= 6 && val.length <= 96) {
          pushCode(val);
        }
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    } catch {
      // ignore invalid regex
    }
  }

  // RealKid keys: RKPREM-ED70FBC8E560B5E1671888CF7A612056 (or RKKEY-..., RKTEMP-..., RKFREE-..., RK...-...)
  const rkRe = /(?<![a-zA-Z0-9_-])(RK[A-Z0-9]{1,12}-[A-Za-z0-9]{12,64})(?![a-zA-Z0-9_-])/gi;
  let m: RegExpExecArray | null;
  while ((m = rkRe.exec(cleaned)) !== null) {
    pushCode(m[1]);
  }

  return found;
}

export class BananaRedeemService {
  private deps: BananaRedeemDeps;
  private panels: Record<RedeemTargetId, BananaRedeemPanelInfo | null> = {
    banana: null,
    realkid: null,
  };
  private triedCodes = new Set<string>();
  private queue: QueuedRedeemJob[] = [];
  private busy = false;
  private history: BananaRedeemHistoryItem[] = [];
  private lastErrors: Record<RedeemTargetId, string | null> = {
    banana: null,
    realkid: null,
  };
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
    let realkidSuccessCount = 0;
    let realkidFailedCount = 0;

    for (const item of this.history) {
      if (item.target === 'realkid') {
        if (item.status === 'success') realkidSuccessCount += 1;
        else if (item.status === 'failed') realkidFailedCount += 1;
      } else {
        if (item.status === 'success') successCount += 1;
        else if (item.status === 'failed') failedCount += 1;
      }
    }

    const clonePanel = (p: BananaRedeemPanelInfo | null): BananaRedeemPanelInfo | null =>
      p
        ? {
            ...p,
            buttons: { ...p.buttons },
            allButtons: [...p.allButtons],
            slashCommand: p.slashCommand ? { ...p.slashCommand } : undefined,
          }
        : null;

    return {
      enabled: cfg.enabled,
      realkidEnabled: cfg.realkidEnabled,
      busy: this.busy,
      queueLength: this.queue.length,
      panel: clonePanel(this.panels.banana),
      realkidPanel: clonePanel(this.panels.realkid),
      triedCount: this.triedCodes.size,
      successCount,
      failedCount,
      realkidSuccessCount,
      realkidFailedCount,
      lastError: this.lastErrors.banana,
      realkidLastError: this.lastErrors.realkid,
      history: [...this.history],
    };
  }

  public clearHistory() {
    this.history = [];
    this.triedCodes.clear();
    this.lastErrors = { banana: null, realkid: null };
    this.deps.onStateChange();
  }

  private rememberTriedCode(target: RedeemTargetId, code: string) {
    const norm = `${target}:${code.trim().toLowerCase()}`;
    if (this.triedCodes.size >= 1500) {
      const oldest = this.triedCodes.values().next().value;
      if (oldest) this.triedCodes.delete(oldest);
    }
    this.triedCodes.add(norm);
  }

  private hasTriedCode(target: RedeemTargetId, code: string): boolean {
    return this.triedCodes.has(`${target}:${code.trim().toLowerCase()}`);
  }

  private parsePanelMessage(
    target: RedeemTargetId,
    msg: {
      id?: string;
      channel_id?: string;
      application_id?: string;
      author?: { id?: string; username?: string; bot?: boolean };
      embeds?: Array<{ title?: string; description?: string }>;
      components?: unknown[];
    },
    guildId: string,
    channelId: string,
    channelName?: string
  ): BananaRedeemPanelInfo | null {
    if (!msg?.id || !Array.isArray(msg.components)) return null;

    const rawButtons: Array<{ customId: string; label: string }> = [];
    collectButtonsRecursive(msg.components, rawButtons);
    if (rawButtons.length === 0) return null;

    const buttons: BananaPanelButtons = {};
    const allButtons: DiscoveredPanelButton[] = [];

    for (const rawBtn of rawButtons) {
      const classified = classifyButtonLabel(rawBtn.label, rawBtn.customId);
      const kind: BananaButtonType = classified || 'auto_first';
      allButtons.push({
        customId: rawBtn.customId,
        label: rawBtn.label,
        kind,
      });
      if (classified && !buttons[classified]) {
        buttons[classified] = {
          customId: rawBtn.customId,
          label: rawBtn.label,
        };
      }
    }

    if (target === 'banana') {
      if (!buttons.redeem && !buttons.redeem_temp && !buttons.redeem_hwid) {
        return null;
      }
    } else {
      // For RealKid, prioritize any button whose label/custom_id mentions redeem/key/claim/prem, else allow first button
      if (!buttons.redeem && allButtons.length > 0) {
        const preferred =
          allButtons.find((b) => /redeem|key|claim|prem|script|nhập/i.test(`${b.label} ${b.customId}`)) ||
          allButtons[0];
        buttons.redeem = { customId: preferred.customId, label: preferred.label };
      }
      if (!buttons.redeem) return null;
    }

    const appId = msg.application_id || msg.author?.id || '';
    if (!appId) return null;

    return {
      target,
      guildId,
      channelId,
      channelName,
      messageId: msg.id,
      applicationId: appId,
      botUsername: msg.author?.username || (target === 'realkid' ? 'RealKidBot' : 'BananaBot'),
      mode: 'button_modal',
      buttons,
      allButtons,
      discoveredAt: Date.now(),
    };
  }

  private async discoverSlashRedeemInGuild(
    guildId: string,
    channelId: string,
    channelName?: string
  ): Promise<BananaRedeemPanelInfo | null> {
    if (!guildId) return null;
    const res = await fetch(`${DISCORD_API_BASE}/guilds/${guildId}/application-command-index`, {
      method: 'GET',
      headers: this.deps.getHeaders(),
    }).catch(() => null);
    if (!res || !res.ok) return null;

    const data = (await res.json()) as {
      application_commands?: Array<{
        id?: string;
        version?: string;
        name?: string;
        type?: number;
        application_id?: string;
        options?: Array<{ name?: string; type?: number; required?: boolean }>;
      }>;
      applications?: Array<{ id?: string; name?: string }>;
    };

    const cmds = Array.isArray(data.application_commands) ? data.application_commands : [];
    const apps = new Map<string, string>();
    for (const a of data.applications || []) {
      if (a.id && a.name) apps.set(a.id, a.name);
    }

    const matches = cmds
      .filter((c) => c.type === 1 && c.id && c.version && c.application_id && c.name)
      .filter((c) => /redeem|claim|whitelist|key/i.test(c.name || ''))
      .sort((a, b) => {
        const aApp = (apps.get(a.application_id!) || '').toLowerCase();
        const bApp = (apps.get(b.application_id!) || '').toLowerCase();
        const aScore = (a.name === 'redeem' ? 2 : 0) + (aApp.includes('realkid') || aApp.includes('real') ? 3 : 0);
        const bScore = (b.name === 'redeem' ? 2 : 0) + (bApp.includes('realkid') || bApp.includes('real') ? 3 : 0);
        return bScore - aScore;
      });

    const picked = matches[0];
    if (!picked) return null;

    const strOpt =
      (picked.options || []).find((o) => o.type === 3 && /key|code|token|license/i.test(o.name || '')) ||
      (picked.options || []).find((o) => o.type === 3) ||
      picked.options?.[0];

    return {
      target: 'realkid',
      guildId,
      channelId,
      channelName,
      messageId: '',
      applicationId: picked.application_id!,
      botUsername: apps.get(picked.application_id!) || 'RealKidBot',
      mode: 'slash_command',
      buttons: {},
      allButtons: [],
      slashCommand: {
        id: picked.id!,
        version: picked.version!,
        name: picked.name!,
        applicationId: picked.application_id!,
        optionName: strOpt?.name || 'key',
      },
      discoveredAt: Date.now(),
    };
  }

  private async inspectChannelForPanel(
    target: RedeemTargetId,
    channelId: string
  ): Promise<BananaRedeemPanelInfo | null> {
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

    if (msgRes && msgRes.ok) {
      const messages = (await msgRes.json()) as Array<{
        id?: string;
        channel_id?: string;
        application_id?: string;
        author?: { id?: string; username?: string; bot?: boolean };
        embeds?: Array<{ title?: string; description?: string }>;
        components?: unknown[];
      }>;

      const keyword = target === 'realkid' ? 'real' : 'banana';
      const sorted = [...messages].sort((a, b) => {
        const aScore =
          ((a.author?.username || '').toLowerCase().includes(keyword) ? 2 : 0) +
          (extractEmbedText(a.embeds).toLowerCase().includes(keyword) ? 2 : 0) +
          (extractEmbedText(a.embeds).toLowerCase().includes('redeem') ? 1 : 0);
        const bScore =
          ((b.author?.username || '').toLowerCase().includes(keyword) ? 2 : 0) +
          (extractEmbedText(b.embeds).toLowerCase().includes(keyword) ? 2 : 0) +
          (extractEmbedText(b.embeds).toLowerCase().includes('redeem') ? 1 : 0);
        return bScore - aScore;
      });

      for (const m of sorted) {
        const parsed = this.parsePanelMessage(target, m, guildId, channelId, channelName);
        if (parsed) {
          return parsed;
        }
      }
    }

    // Fallback for RealKid if the redeem channel uses /redeem slash command instead of a button panel
    if (target === 'realkid' && guildId) {
      const slashPanel = await this.discoverSlashRedeemInGuild(guildId, channelId, channelName);
      if (slashPanel) return slashPanel;
    }

    return null;
  }

  public async discoverPanel(targetIdRaw?: string, target: RedeemTargetId = 'banana'): Promise<BananaRedeemPanelInfo> {
    const token = this.deps.getToken();
    if (!token) {
      throw new Error('Cần xác thực Discord Token trước khi dò panel Redeem.');
    }

    const cfg = this.deps.getConfig();
    const configuredChannel =
      target === 'realkid' ? cfg.realkidPanelChannelId.trim() : cfg.panelChannelId.trim();
    const cleaned = (targetIdRaw || '').replace(/[<#>]/g, '').trim();
    const labelName = target === 'realkid' ? 'RealKid' : 'Banana';

    const savePanel = (found: BananaRedeemPanelInfo, fallbackGuild = '') => {
      this.panels[target] = found;
      this.lastErrors[target] = null;
      if (target === 'realkid') {
        this.deps.updateConfig({
          realkidPanelChannelId: found.channelId,
          realkidPanelGuildId: found.guildId || fallbackGuild,
        });
      } else {
        this.deps.updateConfig({
          panelChannelId: found.channelId,
          panelGuildId: found.guildId || fallbackGuild,
        });
      }
      this.deps.onLog(
        'success',
        labelName,
        found.mode === 'slash_command'
          ? `Đã nhận diện lệnh /${found.slashCommand?.name} tại #${found.channelName || found.channelId}`
          : `Đã tìm thấy panel ${found.botUsername} tại #${found.channelName || found.channelId} (${found.allButtons.length} nút)`
      );
      this.deps.onStateChange();
    };

    if (cleaned) {
      const asChannel = await this.inspectChannelForPanel(target, cleaned);
      if (asChannel) {
        savePanel(asChannel);
        return asChannel;
      }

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
          .filter((c) => {
            const n = (c.name || '').toLowerCase();
            const t = (c.topic || '').toLowerCase();
            if (target === 'realkid') {
              return n.includes('redeem') || n.includes('panel') || n.includes('claim') || n.includes('key');
            }
            return t.includes('banana-panel') || n.includes('member-panel') || n.includes('panel');
          });

        for (const ch of prioritized) {
          const found = await this.inspectChannelForPanel(target, ch.id);
          if (found) {
            savePanel(found, cleaned);
            return found;
          }
        }
      }

      throw new Error(
        `Không tìm thấy nút/lệnh Redeem của ${labelName} trong ID ${cleaned}.`
      );
    }

    if (configuredChannel) {
      const found = await this.inspectChannelForPanel(target, configuredChannel);
      if (found) {
        savePanel(found);
        return found;
      }
    }

    if (target === 'banana') {
      const candidates = this.deps.getKnownPanelCandidateChannels();
      for (const cand of candidates) {
        const found = await this.inspectChannelForPanel('banana', cand.channelId);
        if (found) {
          savePanel(found, cand.guildId || '');
          return found;
        }
      }
    }

    throw new Error(
      target === 'realkid'
        ? 'Chưa tìm thấy panel Redeem RealKid. Hãy kiểm tra quyền xem kênh 1537039107501596714.'
        : 'Chưa tìm thấy kênh #member-panel Banana. Hãy dán Channel ID vào rồi bấm Dò Panel.'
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

    // 1. Capture bot's ephemeral / channel reply to active submission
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

    const cfg = this.deps.getConfig();
    if (!cfg.enabled && !cfg.realkidEnabled) return;

    const selfId = this.deps.getSelfUserId();
    if (selfId && msg.author?.id === selfId) return;
    if (!cfg.allowBotMessages && msg.author?.bot) return;

    const fullText = [msg.content || '', extractEmbedText(msg.embeds)].filter(Boolean).join('\n');
    if (!fullText.trim()) return;

    const meta = this.deps.resolveChannelMeta(msg.channel_id);
    const authorName = msg.author?.global_name || msg.author?.username || 'unknown';

    // 2. Check RealKid keys (RKPREM-...)
    if (cfg.realkidEnabled) {
      const rkPanel = this.panels.realkid;
      const isRkPanelBot = rkPanel && msg.channel_id === rkPanel.channelId && msg.author?.id === rkPanel.applicationId;
      const rkGuilds = parseIdList(cfg.realkidWatchGuildIds);
      const rkChannels = parseIdList(cfg.realkidWatchChannelIds);
      const rkScopeOk =
        !isRkPanelBot &&
        (rkGuilds.size === 0 || (msg.guild_id ? rkGuilds.has(msg.guild_id) : false)) &&
        (rkChannels.size === 0 || rkChannels.has(msg.channel_id));

      if (rkScopeOk) {
        const rkCodes = extractRealKidCodes(fullText, cfg.realkidCustomRegex);
        for (const code of rkCodes) {
          if (this.hasTriedCode('realkid', code)) continue;
          this.rememberTriedCode('realkid', code);

          this.deps.onLog(
            'info',
            'RealKid',
            `Phát hiện key "${code}" từ @${msg.author?.username || authorName} tại ${
              meta.channelName ? `#${meta.channelName}` : msg.channel_id
            } -> Đưa vào hàng đợi Redeem.`
          );

          this.enqueueJob({
            target: 'realkid',
            code,
            buttonType: 'redeem',
            customIdOverride: cfg.realkidButtonCustomId || undefined,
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
    }

    // 3. Check Banana Hub keys (6064479b)
    if (cfg.enabled) {
      const bPanel = this.panels.banana;
      const isBPanelBot = bPanel && msg.channel_id === bPanel.channelId && msg.author?.id === bPanel.applicationId;
      const bGuilds = parseIdList(cfg.watchGuildIds);
      const bChannels = parseIdList(cfg.watchChannelIds);
      const bScopeOk =
        !isBPanelBot &&
        (bGuilds.size === 0 || (msg.guild_id ? bGuilds.has(msg.guild_id) : false)) &&
        (bChannels.size === 0 || bChannels.has(msg.channel_id));

      if (bScopeOk) {
        const bCodes = extractBananaCodes(fullText, cfg.customRegex);
        for (const code of bCodes) {
          if (this.hasTriedCode('banana', code)) continue;
          this.rememberTriedCode('banana', code);

          this.deps.onLog(
            'info',
            'Banana',
            `Phát hiện key "${code}" từ @${msg.author?.username || authorName} tại ${
              meta.channelName ? `#${meta.channelName}` : msg.channel_id
            } -> Đưa vào hàng đợi Redeem.`
          );

          this.enqueueJob({
            target: 'banana',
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
    target?: RedeemTargetId;
    code: string;
    buttonType?: BananaButtonType;
    customIdOverride?: string;
    sourceType?: 'manual' | 'command';
    authorUsername?: string;
    channelId?: string;
  }): Promise<BananaRedeemHistoryItem> {
    const cleanCode = (params.code || '').trim().replace(/^`|`$/g, '');
    if (!cleanCode) {
      throw new Error('Vui lòng nhập mã code để redeem.');
    }

    const target: RedeemTargetId =
      params.target || (/^RK[A-Z0-9]*-/i.test(cleanCode) ? 'realkid' : 'banana');

    const cfg = this.deps.getConfig();
    this.rememberTriedCode(target, cleanCode);
    const meta = params.channelId ? this.deps.resolveChannelMeta(params.channelId) : {};

    return new Promise<BananaRedeemHistoryItem>((resolve, reject) => {
      this.enqueueJob({
        target,
        code: cleanCode,
        buttonType: params.buttonType || (target === 'banana' ? cfg.buttonType || 'redeem' : 'redeem'),
        customIdOverride: params.customIdOverride || (target === 'realkid' ? cfg.realkidButtonCustomId || undefined : undefined),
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
    if (this.queue.length >= 30) {
      const err = new Error('Hàng đợi Auto-Redeem đã đầy (30 code).');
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
        const logSource = job.target === 'realkid' ? 'RealKid' : 'Banana';
        try {
          const item = await this.executeRedeemJob(job);
          job.resolve?.(item);
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          this.lastErrors[job.target] = errMsg;
          const failItem: BananaRedeemHistoryItem = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            target: job.target,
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
          this.deps.onLog('error', logSource, `Redeem "${job.code}" lỗi: ${errMsg}`);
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
    if (this.history.length > 60) {
      this.history.length = 60;
    }
    this.deps.onStateChange();
  }

  private async postInteraction(target: RedeemTargetId, payload: Record<string, unknown>): Promise<void> {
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
        this.panels[target] = null;
      }
      throw new Error(`Discord Interaction API (${res.status}): ${txt.slice(0, 140)}`);
    }
  }

  private buildModalSubmitComponents(modal: RawModalPayload, code: string): Array<Record<string, unknown>> {
    const rows = Array.isArray(modal.components) ? modal.components : [];
    for (const row of rows) {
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
    throw new Error('Modal không chứa ô nhập TextInput hợp lệ.');
  }

  private async executeRedeemJob(job: QueuedRedeemJob): Promise<BananaRedeemHistoryItem> {
    const token = this.deps.getToken();
    const sessionId = this.deps.getSessionId();
    if (!token || !sessionId) {
      throw new Error('Gateway chưa kết nối (thiếu session_id). Hãy Khởi chạy bot trước.');
    }

    const cfg = this.deps.getConfig();
    const configuredChannel =
      job.target === 'realkid' ? cfg.realkidPanelChannelId.trim() : cfg.panelChannelId.trim();
    const logSource = job.target === 'realkid' ? 'RealKid' : 'Banana';

    let panel = this.panels[job.target];
    if (!panel || Date.now() - panel.discoveredAt > 30 * 60 * 1000) {
      panel = await this.discoverPanel(configuredChannel || undefined, job.target);
    }

    const historyItem: BananaRedeemHistoryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      target: job.target,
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
      botReply: `Đang thực thi redeem (${logSource})...`,
      createdAt: Date.now(),
    };
    this.pushHistory(historyItem);

    let actionLabel = 'Redeem';
    let reply: string | null = null;

    if (panel.mode === 'slash_command' && panel.slashCommand) {
      const cmd = panel.slashCommand;
      actionLabel = `/${cmd.name}`;
      const submitNonce = this.nextNonce();
      this.activeSubmitNonce = submitNonce;
      const outcomePromise = new Promise<string | null>((resolve) => {
        const timer = setTimeout(() => {
          this.pendingOutcomes.delete(submitNonce);
          resolve(null);
        }, 7000);
        this.pendingOutcomes.set(submitNonce, {
          nonce: submitNonce,
          applicationId: cmd.applicationId,
          channelId: panel!.channelId,
          resolve,
          timer,
        });
      });

      await this.postInteraction(job.target, {
        type: 2,
        application_id: cmd.applicationId,
        guild_id: panel.guildId || undefined,
        channel_id: panel.channelId,
        session_id: sessionId,
        nonce: submitNonce,
        data: {
          version: cmd.version,
          id: cmd.id,
          name: cmd.name,
          type: 1,
          options: [
            {
              type: 3,
              name: cmd.optionName || 'key',
              value: job.code,
            },
          ],
        },
      });

      reply = await outcomePromise;
      if (this.activeSubmitNonce === submitNonce) {
        this.activeSubmitNonce = null;
      }
    } else {
      const overrideBtn = job.customIdOverride
        ? panel.allButtons.find((b) => b.customId === job.customIdOverride) || {
            customId: job.customIdOverride,
            label: 'Custom Button',
          }
        : null;

      const button =
        overrideBtn ||
        panel.buttons[job.buttonType] ||
        panel.buttons.redeem ||
        panel.buttons.redeem_temp ||
        panel.buttons.redeem_hwid ||
        panel.allButtons[0];

      if (!button) {
        throw new Error(`Không tìm thấy nút Redeem trên panel ${logSource}.`);
      }
      actionLabel = button.label;

      // 1. Click button (type: 3) -> wait for INTERACTION_MODAL_CREATE
      const clickNonce = this.nextNonce();
      const modalPromise = new Promise<RawModalPayload>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pendingModals.delete(clickNonce);
          reject(new Error(`Hết thời gian chờ ${panel?.botUsername || logSource} mở Modal (9s).`));
        }, 9000);
        this.pendingModals.set(clickNonce, {
          nonce: clickNonce,
          applicationId: panel!.applicationId,
          channelId: panel!.channelId,
          resolve,
          reject,
          timer,
        });
      });

      await this.postInteraction(job.target, {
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

      // 2. Submit modal (type: 5) -> capture ephemeral reply
      const submitNonce = this.nextNonce();
      this.activeSubmitNonce = submitNonce;
      const outcomePromise = new Promise<string | null>((resolve) => {
        const timer = setTimeout(() => {
          this.pendingOutcomes.delete(submitNonce);
          resolve(null);
        }, 6500);
        this.pendingOutcomes.set(submitNonce, {
          nonce: submitNonce,
          applicationId: panel!.applicationId,
          channelId: panel!.channelId,
          resolve,
          timer,
        });
      });

      const modalComponents = this.buildModalSubmitComponents(modal, job.code);
      await this.postInteraction(job.target, {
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

      reply = await outcomePromise;
      if (this.activeSubmitNonce === submitNonce) {
        this.activeSubmitNonce = null;
      }
    }

    historyItem.finishedAt = Date.now();
    this.lastErrors[job.target] = null;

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
          lower.includes('premium') ||
          lower.includes('thành công') ||
          lower.includes('key:'));

      historyItem.status = looksSuccess ? 'success' : looksFailed ? 'failed' : 'submitted';
    } else {
      historyItem.status = 'submitted';
      historyItem.botReply = `Đã gửi (${actionLabel}) thành công (Bot không trả về nội dung ephemeral).`;
    }

    const logLevel =
      historyItem.status === 'success'
        ? 'success'
        : historyItem.status === 'failed'
        ? 'warn'
        : 'info';
    this.deps.onLog(
      logLevel,
      logSource,
      `[${actionLabel}] Code "${job.code}" -> ${historyItem.botReply.replace(/\s+/g, ' ').slice(0, 140)}`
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

    const targetTag = item.target === 'realkid' ? 'RealKid' : 'Banana';
    const loc = item.channelName
      ? `#${item.channelName}${item.guildName ? ` · ${item.guildName}` : ''}`
      : item.channelId
      ? `<#${item.channelId}>`
      : 'Manual';

    const lines = [
      `**[${targetTag} Auto-Redeem · ${statusTag}]** \`${item.code}\` (<t:${Math.floor((item.finishedAt || item.createdAt) / 1000)}:R>)`,
      item.authorUsername ? `**Nguồn:** @${item.authorUsername} · ${loc}` : `**Nguồn:** ${loc}`,
      `\`\`\`\n${item.botReply.replace(/```/g, '`\u200b``').slice(0, 1500)}\n\`\`\``,
    ];

    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: `${targetTag} Auto-Redeem`,
        content: lines.join('\n').slice(0, 1990),
      }),
    }).catch(() => {});
  }
}
