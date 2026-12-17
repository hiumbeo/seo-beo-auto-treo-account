import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Hash,
  KeyRound,
  Play,
  RefreshCw,
  Search,
  Trash2,
  Webhook,
} from 'lucide-react';
import type {
  ActivityConfig,
  BananaButtonType,
  BananaRedeemPublicState,
  RedeemTargetId,
} from '../types';

interface BananaRedeemTabProps {
  bananaRedeem: BananaRedeemPublicState;
  config: ActivityConfig;
  gatewayConnected: boolean;
  onUpdateConfig: (partial: Partial<ActivityConfig>) => Promise<void>;
  onDiscoverPanel: (targetId?: string, target?: RedeemTargetId) => Promise<void>;
  onRedeemNow: (
    code: string,
    buttonType: BananaButtonType,
    target: RedeemTargetId,
    customIdOverride?: string
  ) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

const BUTTON_LABELS: Record<BananaButtonType, string> = {
  redeem: 'Redeem Code (Key chính)',
  redeem_temp: 'Redeem Temp Code (Key tạm)',
  redeem_hwid: 'Redeem Reset HWID Code',
  auto_first: 'Nút đầu tiên tìm thấy',
};

export function BananaRedeemTab({
  bananaRedeem,
  config,
  gatewayConnected,
  onUpdateConfig,
  onDiscoverPanel,
  onRedeemNow,
  onClearHistory,
}: BananaRedeemTabProps) {
  // Row 1: Banana Cat Hub
  const [bPanelInput, setBPanelInput] = useState(config.bananaPanelChannelId || '');
  const [bWatchGuilds, setBWatchGuilds] = useState(config.bananaWatchGuildIds || '');
  const [bWatchChannels, setBWatchChannels] = useState(config.bananaWatchChannelIds || '');
  const [bRegex, setBRegex] = useState(config.bananaCustomRegex || '');
  const [bButtonType, setBButtonType] = useState<BananaButtonType>(config.bananaButtonType || 'redeem');
  const [bManualCode, setBManualCode] = useState('');

  // Row 2: RealKid Script
  const [rkPanelInput, setRkPanelInput] = useState(config.realkidPanelChannelId || '1537039107501596714');
  const [rkWatchGuilds, setRkWatchGuilds] = useState(config.realkidWatchGuildIds || '');
  const [rkWatchChannels, setRkWatchChannels] = useState(config.realkidWatchChannelIds || '');
  const [rkRegex, setRkRegex] = useState(config.realkidCustomRegex || '');
  const [rkButtonCid, setRkButtonCid] = useState(config.realkidButtonCustomId || '');
  const [rkManualCode, setRkManualCode] = useState('');

  // Shared
  const [webhookInput, setWebhookInput] = useState(config.bananaWebhookUrl || '');
  const [discoveringTarget, setDiscoveringTarget] = useState<RedeemTargetId | null>(null);
  const [redeemingTarget, setRedeemingTarget] = useState<RedeemTargetId | null>(null);
  const [savingTarget, setSavingTarget] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | RedeemTargetId>('all');

  useEffect(() => {
    setBPanelInput(config.bananaPanelChannelId || '');
    setBWatchGuilds(config.bananaWatchGuildIds || '');
    setBWatchChannels(config.bananaWatchChannelIds || '');
    setBRegex(config.bananaCustomRegex || '');
    setBButtonType(config.bananaButtonType || 'redeem');
    setRkPanelInput(config.realkidPanelChannelId || '1537039107501596714');
    setRkWatchGuilds(config.realkidWatchGuildIds || '');
    setRkWatchChannels(config.realkidWatchChannelIds || '');
    setRkRegex(config.realkidCustomRegex || '');
    setRkButtonCid(config.realkidButtonCustomId || '');
    setWebhookInput(config.bananaWebhookUrl || '');
  }, [config]);

  const handleDiscover = async (target: RedeemTargetId) => {
    setDiscoveringTarget(target);
    try {
      const id = target === 'realkid' ? rkPanelInput.trim() : bPanelInput.trim();
      await onDiscoverPanel(id || undefined, target);
    } finally {
      setDiscoveringTarget(null);
    }
  };

  const handleSaveBanana = async () => {
    setSavingTarget('banana');
    try {
      await onUpdateConfig({
        bananaPanelChannelId: bPanelInput.trim(),
        bananaWatchGuildIds: bWatchGuilds.trim(),
        bananaWatchChannelIds: bWatchChannels.trim(),
        bananaCustomRegex: bRegex.trim(),
        bananaButtonType: bButtonType,
      });
    } finally {
      setSavingTarget(null);
    }
  };

  const handleSaveRealKid = async () => {
    setSavingTarget('realkid');
    try {
      await onUpdateConfig({
        realkidPanelChannelId: rkPanelInput.trim(),
        realkidWatchGuildIds: rkWatchGuilds.trim(),
        realkidWatchChannelIds: rkWatchChannels.trim(),
        realkidCustomRegex: rkRegex.trim(),
        realkidButtonCustomId: rkButtonCid.trim(),
      });
    } finally {
      setSavingTarget(null);
    }
  };

  const handleSaveShared = async () => {
    setSavingTarget('shared');
    try {
      await onUpdateConfig({
        bananaWebhookUrl: webhookInput.trim(),
      });
    } finally {
      setSavingTarget(null);
    }
  };

  const handleManualRedeem = async (target: RedeemTargetId) => {
    const code = target === 'realkid' ? rkManualCode.trim() : bManualCode.trim();
    if (!code) return;
    setRedeemingTarget(target);
    try {
      await onRedeemNow(
        code,
        target === 'banana' ? bButtonType : 'redeem',
        target,
        target === 'realkid' ? rkButtonCid.trim() || undefined : undefined
      );
      if (target === 'realkid') setRkManualCode('');
      else setBManualCode('');
    } finally {
      setRedeemingTarget(null);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await onClearHistory();
    } finally {
      setClearing(false);
    }
  };

  const filteredHistory =
    historyFilter === 'all'
      ? bananaRedeem.history
      : bananaRedeem.history.filter((h) => h.target === historyFilter);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-4 border border-[#232C3F] rounded-lg bg-[#111622] divide-y sm:divide-y-0 sm:divide-x divide-[#232C3F]">
        <div className="p-4">
          <div className="text-xs text-slate-400">Dòng 1 · Banana Cat Hub</div>
          <div
            className={`text-base font-semibold mt-1 ${
              config.bananaAutoRedeemEnabled ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            {config.bananaAutoRedeemEnabled ? 'Đang bật Auto' : 'Đang tắt'}
          </div>
          <div className="text-xs text-slate-500 font-mono mt-0.5">
            OK {bananaRedeem.successCount} · Lỗi {bananaRedeem.failedCount}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Dòng 2 · RealKid Script</div>
          <div
            className={`text-base font-semibold mt-1 ${
              config.realkidAutoRedeemEnabled ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            {config.realkidAutoRedeemEnabled ? 'Đang bật Auto' : 'Đang tắt'}
          </div>
          <div className="text-xs text-slate-500 font-mono mt-0.5">
            OK {bananaRedeem.realkidSuccessCount} · Lỗi {bananaRedeem.realkidFailedCount}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Gateway & Hàng đợi</div>
          <div className="text-base font-semibold text-[#818CF8] font-mono tabular-nums mt-1">
            {bananaRedeem.busy ? 'Đang xử lý...' : gatewayConnected ? 'Đang canh chat' : 'Chưa kết nối'}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            Chờ: {bananaRedeem.queueLength} · Đã thử: {bananaRedeem.triedCount}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Lọc Tin Bot / Webhook</div>
          <label className="mt-1.5 inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.bananaAllowBotMessages}
              onChange={(e) => onUpdateConfig({ bananaAllowBotMessages: e.target.checked })}
              className="w-3.5 h-3.5 accent-[#5865F2]"
            />
            Bắt key từ Bot khác
          </label>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Snipe đã tự lọc bỏ hoàn toàn Bot
          </div>
        </div>
      </div>

      {/* DÒNG 1: BANANA CAT HUB */}
      <div className="bg-[#111622] border border-[#232C3F] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#232C3F] flex flex-wrap items-center justify-between gap-4 bg-[#141A29]">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded">
              DÒNG 1 · BANANA
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Auto Redeem Banana Cat Hub
              </h2>
              <p className="text-xs text-slate-400">
                Bắt key hex 8 ký tự kiểu <span className="font-mono text-slate-200">6064479b</span> rồi tự bấm nút{' '}
                <span className="font-mono text-slate-200">Redeem Code</span> ở <span className="font-mono text-slate-200">#member-panel</span>.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 bg-[#090C12] border border-[#232C3F] rounded-md">
            <input
              type="checkbox"
              checked={config.bananaAutoRedeemEnabled}
              onChange={(e) => onUpdateConfig({ bananaAutoRedeemEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#5865F2]"
            />
            <span className="text-xs font-semibold text-white">Bật Auto Banana</span>
          </label>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-6">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Channel ID #member-panel (hoặc Guild ID Banana Hub)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={bPanelInput}
                  onChange={(e) => setBPanelInput(e.target.value)}
                  placeholder="Bỏ trống = tự dò theo topic banana-panel:member"
                  className="flex-1 bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                />
                <button
                  type="button"
                  disabled={discoveringTarget === 'banana'}
                  onClick={() => handleDiscover('banana')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#182032] hover:bg-[#222D45] border border-[#2C374F] disabled:opacity-50 text-white rounded-md whitespace-nowrap shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  {discoveringTarget === 'banana' ? 'Đang dò...' : 'Dò Panel'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Nút bấm trên Panel
              </label>
              <select
                value={bButtonType}
                onChange={(e) => setBButtonType(e.target.value as BananaButtonType)}
                className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs text-white outline-none"
              >
                <option value="redeem">{BUTTON_LABELS.redeem}</option>
                <option value="redeem_temp">{BUTTON_LABELS.redeem_temp}</option>
                <option value="redeem_hwid">{BUTTON_LABELS.redeem_hwid}</option>
              </select>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Test / Redeem Tay Banana
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={bManualCode}
                  onChange={(e) => setBManualCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleManualRedeem('banana');
                  }}
                  placeholder="6064479b"
                  className="flex-1 min-w-0 bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                />
                <button
                  type="button"
                  disabled={redeemingTarget === 'banana' || !bManualCode.trim()}
                  onClick={() => handleManualRedeem('banana')}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md shrink-0"
                >
                  {redeemingTarget === 'banana' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  Gửi
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={bWatchGuilds}
              onChange={(e) => setBWatchGuilds(e.target.value)}
              placeholder="Lọc Server IDs (trống = mọi server)"
              className="bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-1.5 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
            />
            <input
              type="text"
              value={bWatchChannels}
              onChange={(e) => setBWatchChannels(e.target.value)}
              placeholder="Lọc Channel IDs (trống = mọi kênh)"
              className="bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-1.5 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={bRegex}
                onChange={(e) => setBRegex(e.target.value)}
                placeholder="Regex thêm (tùy chọn)"
                className="flex-1 min-w-0 bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-1.5 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
              />
              <button
                type="button"
                disabled={savingTarget === 'banana'}
                onClick={handleSaveBanana}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-50 text-white rounded-md shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                Lưu
              </button>
            </div>
          </div>

          {bananaRedeem.panel && (
            <div className="p-2.5 bg-[#090C12] border border-[#1C2436] rounded-md text-xs text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-emerald-400 font-medium">
                Panel: #{bananaRedeem.panel.channelName || bananaRedeem.panel.channelId} ({bananaRedeem.panel.botUsername})
              </span>
              <span className="font-mono text-slate-400">
                Nút: {bananaRedeem.panel.allButtons.map((b) => b.label).join(' / ')}
              </span>
            </div>
          )}
          {bananaRedeem.lastError && (
            <div className="p-2.5 bg-rose-950/50 border border-rose-800/70 rounded-md text-xs text-rose-200">
              {bananaRedeem.lastError}
            </div>
          )}
        </div>
      </div>

      {/* DÒNG 2: REALKID SCRIPT */}
      <div className="bg-[#111622] border border-[#232C3F] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#232C3F] flex flex-wrap items-center justify-between gap-4 bg-[#141A29]">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 text-[11px] font-mono font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30 rounded">
              DÒNG 2 · REALKID
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Auto Redeem RealKid Script
              </h2>
              <p className="text-xs text-slate-400">
                Bắt key form <span className="font-mono text-slate-200">RKPREM-ED70FBC8E560B5E1671888CF7A612056</span> rồi tự redeem tại kênh{' '}
                <span className="font-mono text-slate-200">1537039107501596714</span> (Server <span className="font-mono text-slate-200">1167336337754554390</span>).
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 bg-[#090C12] border border-[#232C3F] rounded-md">
            <input
              type="checkbox"
              checked={config.realkidAutoRedeemEnabled}
              onChange={(e) => onUpdateConfig({ realkidAutoRedeemEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#5865F2]"
            />
            <span className="text-xs font-semibold text-white">Bật Auto RealKid</span>
          </label>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-5">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Channel ID Kênh Redeem RealKid
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={rkPanelInput}
                  onChange={(e) => setRkPanelInput(e.target.value)}
                  placeholder="1537039107501596714"
                  className="flex-1 bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                />
                <button
                  type="button"
                  disabled={discoveringTarget === 'realkid'}
                  onClick={() => handleDiscover('realkid')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#182032] hover:bg-[#222D45] border border-[#2C374F] disabled:opacity-50 text-white rounded-md whitespace-nowrap shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  {discoveringTarget === 'realkid' ? 'Đang dò...' : 'Dò Panel'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Nút / Lệnh RealKid
              </label>
              {bananaRedeem.realkidPanel && bananaRedeem.realkidPanel.allButtons.length > 0 ? (
                <select
                  value={rkButtonCid}
                  onChange={(e) => setRkButtonCid(e.target.value)}
                  className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs text-white outline-none"
                >
                  <option value="">Tự chọn nút Redeem</option>
                  {bananaRedeem.realkidPanel.allButtons.map((b) => (
                    <option key={b.customId} value={b.customId}>
                      {b.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={rkButtonCid}
                  onChange={(e) => setRkButtonCid(e.target.value)}
                  placeholder="Tự dò nút hoặc /redeem"
                  className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                />
              )}
            </div>

            <div className="lg:col-span-4">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Test / Redeem Tay RealKid
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <KeyRound className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={rkManualCode}
                    onChange={(e) => setRkManualCode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleManualRedeem('realkid');
                    }}
                    placeholder="RKPREM-ED70FBC8..."
                    className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md pl-8 pr-2.5 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={redeemingTarget === 'realkid' || !rkManualCode.trim()}
                  onClick={() => handleManualRedeem('realkid')}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md shrink-0"
                >
                  {redeemingTarget === 'realkid' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  Gửi
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={rkWatchGuilds}
              onChange={(e) => setRkWatchGuilds(e.target.value)}
              placeholder="Lọc Server IDs (trống = mọi server)"
              className="bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-1.5 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
            />
            <input
              type="text"
              value={rkWatchChannels}
              onChange={(e) => setRkWatchChannels(e.target.value)}
              placeholder="Lọc Channel IDs (trống = mọi kênh)"
              className="bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-1.5 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={rkRegex}
                onChange={(e) => setRkRegex(e.target.value)}
                placeholder="Regex thêm (tùy chọn)"
                className="flex-1 min-w-0 bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-1.5 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
              />
              <button
                type="button"
                disabled={savingTarget === 'realkid'}
                onClick={handleSaveRealKid}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-50 text-white rounded-md shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                Lưu
              </button>
            </div>
          </div>

          {bananaRedeem.realkidPanel && (
            <div className="p-2.5 bg-[#090C12] border border-[#1C2436] rounded-md text-xs text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-emerald-400 font-medium">
                Kênh: #{bananaRedeem.realkidPanel.channelName || bananaRedeem.realkidPanel.channelId} ({bananaRedeem.realkidPanel.botUsername})
              </span>
              <span className="font-mono text-slate-400">
                {bananaRedeem.realkidPanel.mode === 'slash_command'
                  ? `Slash /${bananaRedeem.realkidPanel.slashCommand?.name}`
                  : `Nút: ${bananaRedeem.realkidPanel.allButtons.map((b) => b.label).join(' / ')}`}
              </span>
            </div>
          )}
          {bananaRedeem.realkidLastError && (
            <div className="p-2.5 bg-rose-950/50 border border-rose-800/70 rounded-md text-xs text-rose-200">
              {bananaRedeem.realkidLastError}
            </div>
          )}
        </div>
      </div>

      {/* WEBHOOK CHUNG */}
      <div className="bg-[#111622] border border-[#232C3F] rounded-lg p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300 shrink-0">
          <Webhook className="w-4 h-4 text-[#5865F2]" />
          Webhook báo kết quả (trống = dùng Snipe Webhook):
        </div>
        <input
          type="text"
          value={webhookInput}
          onChange={(e) => setWebhookInput(e.target.value)}
          placeholder="https://discord.com/api/webhooks/..."
          className="flex-1 bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-1.5 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
        />
        <button
          type="button"
          disabled={savingTarget === 'shared'}
          onClick={handleSaveShared}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#182032] hover:bg-[#222D45] border border-[#2C374F] text-white rounded-md shrink-0"
        >
          <Check className="w-3.5 h-3.5" />
          Lưu Webhook
        </button>
      </div>

      {/* LỊCH SỬ REDEEM */}
      <div className="bg-[#111622] border border-[#232C3F] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#232C3F] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white">
              Lịch sử Auto-Redeem ({filteredHistory.length})
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Lưu các code Banana & RealKid vừa bắt được và phản hồi trực tiếp từ bot.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#090C12] border border-[#232C3F] rounded-md">
              {(['all', 'banana', 'realkid'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setHistoryFilter(f)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    historyFilter === f
                      ? 'bg-[#5865F2] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f === 'all' ? 'Tất cả' : f === 'banana' ? 'Banana' : 'RealKid'}
                </button>
              ))}
            </div>

            {bananaRedeem.history.length > 0 && (
              <button
                type="button"
                disabled={clearing}
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/60 text-rose-300 rounded-md transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa lịch sử
              </button>
            )}
          </div>
        </div>

        <div className="divide-y divide-[#1C2436] bg-[#090C12]">
          {filteredHistory.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Chưa có lượt redeem nào. Hãy bật Auto Banana / Auto RealKid hoặc test nhập code bên trên.
            </div>
          ) : (
            filteredHistory.map((item) => {
              const dt = new Date(item.finishedAt || item.createdAt);
              const timeStr = dt.toLocaleTimeString('vi-VN', {
                timeZone: 'Asia/Ho_Chi_Minh',
                hour12: false,
              });
              const statusColor =
                item.status === 'success'
                  ? 'text-emerald-400 border-emerald-800/70 bg-emerald-950/40'
                  : item.status === 'failed'
                  ? 'text-rose-400 border-rose-800/70 bg-rose-950/40'
                  : item.status === 'pending'
                  ? 'text-amber-400 border-amber-800/70 bg-amber-950/40'
                  : 'text-sky-400 border-sky-800/70 bg-sky-950/40';
              const statusLabel =
                item.status === 'success'
                  ? 'THÀNH CÔNG'
                  : item.status === 'failed'
                  ? 'THẤT BẠI'
                  : item.status === 'pending'
                  ? 'ĐANG GỬI'
                  : 'ĐÃ GỬI';

              return (
                <div key={item.id} className="p-4 space-y-2 hover:bg-[#0E131E] transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border ${
                          item.target === 'realkid'
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {item.target === 'realkid' ? 'REALKID' : 'BANANA'}
                      </span>
                      <span className="px-2 py-0.5 text-xs font-mono font-semibold bg-[#182032] border border-[#2B3752] text-white rounded">
                        {item.code}
                      </span>
                      <span className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${statusColor}`}>
                        {statusLabel}
                      </span>
                      {item.authorUsername && (
                        <span className="text-xs font-mono text-slate-300">
                          @{item.authorUsername}
                        </span>
                      )}
                      {item.channelId && (
                        <span className="inline-flex items-center gap-1 text-xs text-[#818CF8]">
                          <Hash className="w-3 h-3" />
                          {item.channelName || item.channelId}
                        </span>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1 text-xs font-mono text-slate-400 tabular-nums">
                      <Clock className="w-3 h-3" />
                      {timeStr}
                    </div>
                  </div>

                  <div className="bg-[#111622] border border-[#232C3F] rounded-md px-3 py-2 text-xs font-mono text-slate-200 whitespace-pre-wrap break-words">
                    {item.botReply}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
