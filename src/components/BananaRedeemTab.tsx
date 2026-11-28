import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Hash,
  KeyRound,
  Play,
  RefreshCw,
  Search,
  Ticket,
  Trash2,
  Webhook,
} from 'lucide-react';
import type { ActivityConfig, BananaButtonType, BananaRedeemPublicState } from '../types';

interface BananaRedeemTabProps {
  bananaRedeem: BananaRedeemPublicState;
  config: ActivityConfig;
  gatewayConnected: boolean;
  onUpdateConfig: (partial: Partial<ActivityConfig>) => Promise<void>;
  onDiscoverPanel: (targetId?: string) => Promise<void>;
  onRedeemNow: (code: string, buttonType: BananaButtonType) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

const BUTTON_LABELS: Record<BananaButtonType, string> = {
  redeem: 'Redeem Code (Key chính)',
  redeem_temp: 'Redeem Temp Code (Key tạm)',
  redeem_hwid: 'Redeem Reset HWID Code',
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
  const [panelInput, setPanelInput] = useState(config.bananaPanelChannelId || '');
  const [watchGuildsInput, setWatchGuildsInput] = useState(config.bananaWatchGuildIds || '');
  const [watchChannelsInput, setWatchChannelsInput] = useState(config.bananaWatchChannelIds || '');
  const [customRegexInput, setCustomRegexInput] = useState(config.bananaCustomRegex || '');
  const [webhookInput, setWebhookInput] = useState(config.bananaWebhookUrl || '');
  const [manualCode, setManualCode] = useState('');
  const [manualButton, setManualButton] = useState<BananaButtonType>(config.bananaButtonType || 'redeem');

  const [discovering, setDiscovering] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    setPanelInput(config.bananaPanelChannelId || '');
    setWatchGuildsInput(config.bananaWatchGuildIds || '');
    setWatchChannelsInput(config.bananaWatchChannelIds || '');
    setCustomRegexInput(config.bananaCustomRegex || '');
    setWebhookInput(config.bananaWebhookUrl || '');
    setManualButton(config.bananaButtonType || 'redeem');
  }, [
    config.bananaPanelChannelId,
    config.bananaWatchGuildIds,
    config.bananaWatchChannelIds,
    config.bananaCustomRegex,
    config.bananaWebhookUrl,
    config.bananaButtonType,
  ]);

  const handleToggleAuto = async (enabled: boolean) => {
    await onUpdateConfig({ bananaAutoRedeemEnabled: enabled });
  };

  const handleDiscover = async () => {
    setDiscovering(true);
    try {
      await onDiscoverPanel(panelInput.trim() || undefined);
    } finally {
      setDiscovering(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      await onUpdateConfig({
        bananaPanelChannelId: panelInput.trim(),
        bananaWatchGuildIds: watchGuildsInput.trim(),
        bananaWatchChannelIds: watchChannelsInput.trim(),
        bananaCustomRegex: customRegexInput.trim(),
        bananaWebhookUrl: webhookInput.trim(),
        bananaButtonType: manualButton,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleManualRedeem = async () => {
    if (!manualCode.trim()) return;
    setRedeeming(true);
    try {
      await onRedeemNow(manualCode.trim(), manualButton);
      setManualCode('');
    } finally {
      setRedeeming(false);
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

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-4 border border-[#232C3F] rounded-lg bg-[#111622] divide-y sm:divide-y-0 sm:divide-x divide-[#232C3F]">
        <div className="p-4">
          <div className="text-xs text-slate-400">Auto-Redeem</div>
          <div
            className={`text-base font-semibold mt-1 ${
              config.bananaAutoRedeemEnabled ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            {config.bananaAutoRedeemEnabled ? 'Đang bật tự động' : 'Đang tắt'}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {gatewayConnected ? 'Đang nghe tin nhắn Gateway' : 'Chưa kết nối Gateway'}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Panel #member-panel</div>
          <div className="text-base font-semibold text-white font-mono truncate mt-1">
            {bananaRedeem.panel
              ? `#${bananaRedeem.panel.channelName || bananaRedeem.panel.channelId}`
              : config.bananaPanelChannelId || 'Chưa dò'}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {bananaRedeem.panel
              ? `BananaBot · ${Object.keys(bananaRedeem.panel.buttons).length} nút`
              : 'Bấm Dò Panel để nhận diện nút'}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Redeem Thành Công</div>
          <div className="text-base font-semibold text-emerald-400 font-mono tabular-nums mt-1">
            {bananaRedeem.successCount} key
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            Thất bại: {bananaRedeem.failedCount} · Đã thử: {bananaRedeem.triedCount}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Trạng Thái Hàng Đợi</div>
          <div className="text-base font-semibold text-[#818CF8] font-mono tabular-nums mt-1">
            {bananaRedeem.busy ? 'Đang bấm Modal...' : 'Sẵn sàng'}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            Chờ xử lý: {bananaRedeem.queueLength} code
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-[#111622] border border-[#232C3F] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#232C3F] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Cấu hình Auto-Redeem Banana Cat Hub
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tự động bắt các key public dạng <span className="font-mono text-slate-300">6064479b</span> trong chat rồi tự bấm nút{' '}
                  <span className="font-mono text-slate-300">Redeem Code</span> + điền Modal ở <span className="font-mono text-slate-300">#member-panel</span>.
                </p>
              </div>

              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none px-3 py-1.5 bg-[#090C12] border border-[#232C3F] rounded-md">
                <input
                  type="checkbox"
                  checked={config.bananaAutoRedeemEnabled}
                  onChange={(e) => handleToggleAuto(e.target.checked)}
                  className="w-4 h-4 accent-[#5865F2]"
                />
                <span className="text-xs font-semibold text-white">Bật Auto-Redeem</span>
              </label>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Channel ID của #member-panel (hoặc Server ID Banana Hub)
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={panelInput}
                    onChange={(e) => setPanelInput(e.target.value)}
                    placeholder="Dán Channel ID #member-panel (bỏ trống = tự dò theo topic banana-panel:member)"
                    className="flex-1 bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                  />
                  <button
                    type="button"
                    disabled={discovering}
                    onClick={handleDiscover}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#182032] hover:bg-[#222D45] border border-[#2C374F] disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" />
                    {discovering ? 'Đang dò...' : 'Dò Panel'}
                  </button>
                </div>
                {bananaRedeem.panel && (
                  <div className="mt-2 p-2.5 bg-[#090C12] border border-[#1C2436] rounded-md text-xs text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="text-emerald-400 font-medium">
                      Đã nhận diện {bananaRedeem.panel.botUsername || 'BananaBot'}
                    </span>
                    <span className="font-mono text-slate-400">
                      Msg: {bananaRedeem.panel.messageId}
                    </span>
                    <span className="text-slate-400">
                      Nút:{' '}
                      {Object.values(bananaRedeem.panel.buttons)
                        .map((b) => b?.label)
                        .filter(Boolean)
                        .join(' / ')}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Nút mặc định trên Panel
                  </label>
                  <select
                    value={manualButton}
                    onChange={(e) => setManualButton(e.target.value as BananaButtonType)}
                    className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs text-white outline-none"
                  >
                    <option value="redeem">{BUTTON_LABELS.redeem}</option>
                    <option value="redeem_temp">{BUTTON_LABELS.redeem_temp}</option>
                    <option value="redeem_hwid">{BUTTON_LABELS.redeem_hwid}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Custom Regex bắt code thêm (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={customRegexInput}
                    onChange={(e) => setCustomRegexInput(e.target.value)}
                    placeholder="Mặc định đã bắt key hex 8 ký tự như 6064479b"
                    className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Chỉ canh Server IDs (bỏ trống = tất cả server)
                  </label>
                  <input
                    type="text"
                    value={watchGuildsInput}
                    onChange={(e) => setWatchGuildsInput(e.target.value)}
                    placeholder="VD: 123456789012345678, ..."
                    className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Chỉ canh Channel IDs (bỏ trống = mọi kênh)
                  </label>
                  <input
                    type="text"
                    value={watchChannelsInput}
                    onChange={(e) => setWatchChannelsInput(e.target.value)}
                    placeholder="VD: 123456789012345678, ..."
                    className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Webhook className="w-3.5 h-3.5 text-[#5865F2]" />
                    Webhook báo kết quả Redeem (bỏ trống = dùng Snipe Webhook)
                  </span>
                </label>
                <input
                  type="text"
                  value={webhookInput}
                  onChange={(e) => setWebhookInput(e.target.value)}
                  placeholder="https://discord.com/api/webhooks/..."
                  className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md px-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#1C2436]">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.bananaAllowBotMessages}
                    onChange={(e) =>
                      onUpdateConfig({ bananaAllowBotMessages: e.target.checked })
                    }
                    className="w-3.5 h-3.5 accent-[#5865F2]"
                  />
                  Cho phép bắt key từ tin nhắn của Bot / Webhook khác
                </label>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={handleSaveSettings}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#5865F2] hover:bg-[#4752C4] disabled:opacity-50 text-white rounded-md transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingSettings ? 'Đang lưu...' : 'Lưu cấu hình Banana'}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#111622] border border-[#232C3F] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#232C3F]">
              <div className="flex items-center gap-2">
                <Ticket className="w-4 h-4 text-amber-400" />
                <h3 className="text-base font-semibold text-white">Redeem Thủ Công / Test Nhanh</h3>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Dán code để bot tự bấm nút trên <span className="font-mono text-slate-300">#member-panel</span> và điền Modal ngay lập tức (hoặc gõ{' '}
                <span className="font-mono text-slate-300">{config.commandPrefix || '.'}redeem 6064479b</span> trong Discord).
              </p>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Mã Key / Code
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <KeyRound className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleManualRedeem();
                      }}
                      placeholder="VD: 6064479b"
                      className="w-full bg-[#090C12] border border-[#232C3F] focus:border-[#5865F2] rounded-md pl-8 pr-3 py-2 text-xs font-mono text-white placeholder:text-slate-600 outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={redeeming || !manualCode.trim()}
                    onClick={handleManualRedeem}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    {redeeming ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    {redeeming ? 'Đang gửi...' : 'Redeem Ngay'}
                  </button>
                </div>
              </div>

              {bananaRedeem.lastError && (
                <div className="p-3 bg-rose-950/50 border border-rose-800/70 rounded-md text-xs text-rose-200">
                  {bananaRedeem.lastError}
                </div>
              )}
            </div>
          </div>

          <div className="bg-[#111622] border border-[#232C3F] rounded-lg p-5 space-y-2.5 text-xs text-slate-400">
            <div className="text-sm font-semibold text-white">Cơ chế hoạt động</div>
            <p>
              1. Bot nghe mọi tin nhắn mới từ Gateway trên các server/kênh bạn theo dõi (kể cả khi người ta drop key nhầm chỗ trong chat thường).
            </p>
            <p>
              2. Khi phát hiện token dạng key public (ví dụ <span className="font-mono text-slate-200">6064479b</span>), bot tự gửi interaction bấm nút{' '}
              <span className="font-mono text-slate-200">Redeem Code</span> trên panel của <span className="font-mono text-slate-200">BananaBot</span>.
            </p>
            <p>
              3. Ngay khi Discord trả sự kiện mở Modal (<span className="font-mono text-slate-200">INTERACTION_MODAL_CREATE</span>), bot tự điền key và submit trong vài trăm mili-giây, rồi thu lại tin phản hồi ephemeral của BananaBot.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-[#111622] border border-[#232C3F] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#232C3F] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white">
              Lịch sử Auto-Redeem ({bananaRedeem.history.length})
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Lưu các code vừa bắt được, nguồn người gửi và phản hồi từ BananaBot.
            </p>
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

        <div className="divide-y divide-[#1C2436] bg-[#090C12]">
          {bananaRedeem.history.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Chưa có lượt redeem nào. Hãy bật Auto-Redeem hoặc thử nhập 1 code ở khung bên trên.
            </div>
          ) : (
            bananaRedeem.history.map((item) => {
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
                  : 'ĐÃ GỬI MODAL';

              return (
                <div key={item.id} className="p-4 space-y-2.5 hover:bg-[#0E131E] transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2 py-0.5 text-xs font-mono font-semibold bg-[#182032] border border-[#2B3752] text-white rounded">
                        {item.code}
                      </span>
                      <span className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${statusColor}`}>
                        {statusLabel}
                      </span>
                      <span className="text-xs text-slate-400">
                        {item.sourceType === 'auto'
                          ? 'Auto-Sniff'
                          : item.sourceType === 'command'
                          ? 'Lệnh Chat'
                          : 'Thủ công'}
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
