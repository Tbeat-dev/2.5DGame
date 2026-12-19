import { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Lock,
  MessageSquare,
  Plus,
  Send,
  Swords,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import type { MobaProfileState } from '../../game/mobaProfile';
import type { HeroId, ZoroSkinId } from '../../game/types';
import { HeroPortrait } from '../HeroPortrait';
import { CelestialPageHeader, CelestialToast } from './CelestialPrimitives';

interface PartyRoomScreenProps {
  playerName: string;
  selectedHero: HeroId;
  selectedSkin: ZoroSkinId;
  profile: MobaProfileState;
  onStartMatch: () => void;
  onOpenShop: () => void;
  onBack: () => void;
}

interface PartyFriend {
  id: string;
  name: string;
  rank: string;
  status: 'Sẵn sàng' | 'Rảnh';
  img: string;
}

const FRIENDS_LIST: PartyFriend[] = [
  { id: 'f1', name: 'Lyra_Star', rank: 'Thần Thoại II', status: 'Rảnh', img: '/ui/celestial/party/member_2.jpg' },
  { id: 'f2', name: 'Aurelius', rank: 'Cao Thủ I', status: 'Sẵn sàng', img: '/ui/celestial/party/member_3.jpg' },
  { id: 'f3', name: 'Kuro_Blade', rank: 'Tinh Anh IV', status: 'Rảnh', img: '/ui/celestial/party/member_4.jpg' },
  { id: 'f4', name: 'Sora_99', rank: 'Kim Cương I', status: 'Sẵn sàng', img: '/ui/celestial/party/member_5.jpg' },
  { id: 'f5', name: 'Mina_Heals', rank: 'Cao Thủ III', status: 'Rảnh', img: '/ui/celestial/party/member_6.jpg' },
  { id: 'f6', name: 'Valkyrie_Z', rank: 'Chiến Tướng', status: 'Rảnh', img: '/ui/celestial/party/member_7.jpg' },
  { id: 'f7', name: 'Zephyr_X', rank: 'Tinh Anh II', status: 'Sẵn sàng', img: '/ui/celestial/party/member_8.jpg' },
];

export function PartyRoomScreen({
  playerName,
  selectedHero,
  selectedSkin,
  profile,
  onStartMatch,
  onOpenShop,
  onBack,
}: PartyRoomScreenProps) {
  const [roomLocked, setRoomLocked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [allies, setAllies] = useState<(PartyFriend | null)[]>([
    FRIENDS_LIST[0],
    FRIENDS_LIST[1],
    null,
    null,
  ]);
  const [chatLines, setChatLines] = useState<{ sender: string; text: string }[]>([
    { sender: 'Lyra_Star', text: 'Mình sẵn sàng đi đường giữa rồi nhé!' },
    { sender: 'Aurelius', text: 'Cần thêm 2 đồng đội nữa là đủ đội 5.' },
  ]);
  const [chatDraft, setChatDraft] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const roomId = 'CA-5928';

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2200);
  };

  const handleCopyRoom = () => {
    try {
      void navigator.clipboard?.writeText(roomId);
    } catch {
      // ignore
    }
    setCopied(true);
    notify(`Đã sao chép mã phòng: ${roomId}`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleInviteFriend = (friend: PartyFriend) => {
    if (allies.some((a) => a?.id === friend.id)) {
      notify(`${friend.name} đã có mặt trong phòng.`);
      return;
    }
    const emptyIdx = allies.findIndex((a) => a === null);
    if (emptyIdx === -1) {
      notify('Phòng đã đủ 5/5 thành viên!');
      return;
    }
    setAllies((prev) => {
      const next = [...prev];
      next[emptyIdx] = friend;
      return next;
    });
    setChatLines((prev) => [
      ...prev.slice(-4),
      { sender: 'Hệ thống', text: `${friend.name} đã tham gia tổ đội.` },
    ]);
    notify(`Đã mời ${friend.name} vào phòng.`);
  };

  const handleRemoveAlly = (idx: number) => {
    setAllies((prev) => {
      const next = [...prev];
      next[idx] = null;
      return next;
    });
  };

  const handleSendChat = () => {
    const clean = chatDraft.trim();
    if (!clean) return;
    setChatLines((prev) => [...prev.slice(-4), { sender: playerName, text: clean }]);
    setChatDraft('');
  };

  return (
    <div
      data-testid="party-screen"
      className="fixed inset-0 z-10 overflow-hidden bg-[#060918] text-[#f8f5ec] font-ca-body select-none flex flex-col"
    >
      <img
        src="/ui/celestial/party/bg.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-50 z-0"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,9,24,0.82) 0%, rgba(6,9,24,0.28) 45%, rgba(6,9,24,0.92) 100%)',
        }}
      />

      <CelestialPageHeader
        title="PHÒNG TỔ ĐỘI 5V5"
        subtitle={`Phòng: ${roomId} · ${1 + allies.filter(Boolean).length}/5 thành viên`}
        onBack={onBack}
        currencies={profile.currencies}
        onAddCurrency={onOpenShop}
        rightSlot={
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyRoom}
              className="ca-glass-pill rounded-full px-3 h-8 inline-flex items-center gap-1.5 text-[11px] font-ca-hud font-bold text-[#fff1b8] hover:border-[#fff1b8] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{roomId}</span>
            </button>
            <button
              type="button"
              aria-label={roomLocked ? 'Mở khóa phòng' : 'Khóa phòng'}
              onClick={() => {
                setRoomLocked((v) => !v);
                notify(!roomLocked ? 'Đã khóa phòng tổ đội.' : 'Đã mở công khai phòng.');
              }}
              className="ca-glass-pill w-8 h-8 rounded-full flex items-center justify-center text-[#7dd3fc] hover:border-[#fff1b8] cursor-pointer"
            >
              {roomLocked ? <Lock className="w-3.5 h-3.5 text-[#fbbf24]" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>
          </div>
        }
      />

      <div className="relative z-20 flex-1 min-h-0 flex gap-3 sm:gap-4 px-3 sm:px-6 pb-3 overflow-hidden">
        {/* Main Pedestal Area */}
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
          {/* 5 Pedestals */}
          <div className="flex-1 min-h-0 flex items-center justify-center overflow-y-auto ca-scrollbar">
            <div className="w-full max-w-4xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
              {/* Slot 1: Host Player */}
              <div className="relative h-56 sm:h-64 ca-chamfer-md overflow-hidden border-2 border-[#f6d06b] bg-[#07112b]/90 shadow-[0_0_24px_rgba(246,208,107,0.35)] flex flex-col justify-between p-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#f6d06b] text-[#1c1002] font-ca-hud text-[9px] font-extrabold uppercase">
                    <Crown className="w-2.5 h-2.5" />
                    ĐỘI TRƯỞNG
                  </span>
                </div>
                <div className="flex-1 flex items-center justify-center">
                  <HeroPortrait
                    heroId={selectedHero}
                    zoroSkin={selectedSkin}
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg border border-[#f6d06b]/65"
                  />
                </div>
                <div className="text-center">
                  <div className="font-ca-display text-xs sm:text-sm font-bold text-white truncate">
                    {playerName}
                  </div>
                  <div className="font-ca-hud text-[10px] font-bold text-[#7dd3fc]">
                    {profile.rankName} {profile.rankTier}
                  </div>
                </div>
              </div>

              {/* Slots 2-5: Allies or Floating Invite Orbs */}
              {allies.map((ally, idx) =>
                ally ? (
                  <div
                    key={ally.id}
                    className="relative h-56 sm:h-64 ca-chamfer-md overflow-hidden border border-[#38bdf8]/65 bg-[#07112b]/90 flex flex-col justify-end"
                  >
                    <img
                      src={ally.img}
                      alt={ally.name}
                      className="absolute inset-0 w-full h-full object-cover object-top"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#050a1a] via-[#050a1a]/25 to-transparent" />
                    <button
                      type="button"
                      aria-label={`Rời đội ${ally.name}`}
                      onClick={() => handleRemoveAlly(idx)}
                      className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#060918]/80 border border-white/25 flex items-center justify-center text-white/80 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <div className="relative z-10 p-2.5 text-center">
                      <div className="font-ca-display text-xs sm:text-sm font-bold text-white truncate">
                        {ally.name}
                      </div>
                      <div className="font-ca-hud text-[10px] font-bold text-[#fde68a]">
                        {ally.rank}
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    key={`empty-${idx}`}
                    type="button"
                    data-testid={`party-invite-slot-${idx}`}
                    onClick={() => setDrawerOpen(true)}
                    className="h-56 sm:h-64 ca-chamfer-md border-2 border-dashed border-[#38bdf8]/45 bg-[#081530]/60 hover:bg-[#0e224d]/75 hover:border-[#f6d06b]/70 transition-all flex flex-col items-center justify-center gap-2 cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-full border border-[#38bdf8]/70 bg-[#0284c7]/20 flex items-center justify-center text-[#bae6fd] ca-float">
                      <Plus className="w-6 h-6" />
                    </div>
                    <span className="font-ca-hud text-[11px] font-bold uppercase tracking-widest text-[#9ec5f0]">
                      Mời Đồng Đội
                    </span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* Bottom Bar: Team Chat + Map Pill + Start CTA */}
          <div className="ca-glass-panel ca-chamfer-sm p-2.5 sm:p-3 flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div className="max-h-14 overflow-y-auto ca-scrollbar text-[11px] space-y-0.5 pr-1">
                {chatLines.map((c, i) => (
                  <div key={i} className="truncate">
                    <span className="font-bold text-[#7dd3fc]">{c.sender}: </span>
                    <span className="text-[#e2e8f0]">{c.text}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#f6d06b] shrink-0" />
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSendChat();
                  }}
                  placeholder="Nhắn với đồng đội..."
                  className="flex-1 min-w-0 bg-[#050b1d] border border-white/15 rounded px-2.5 py-1 text-xs text-white outline-none focus:border-[#38bdf8]"
                />
                <button
                  type="button"
                  aria-label="Gửi tin nhắn"
                  onClick={handleSendChat}
                  className="px-2.5 py-1 rounded bg-[#0284c7]/80 hover:bg-[#0284c7] text-white cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setDrawerOpen((v) => !v)}
                className="ca-glass-pill ca-chamfer-sm px-3 py-2 text-xs font-ca-hud font-bold text-[#bae6fd] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#f6d06b]" />
                <span>Bạn Bè</span>
              </button>

              <button
                type="button"
                data-testid="party-start-btn"
                onClick={onStartMatch}
                className="ca-cta-gold ca-chamfer-sm px-6 py-2.5 inline-flex items-center gap-2 font-ca-display text-xs sm:text-sm font-extrabold tracking-wider uppercase cursor-pointer whitespace-nowrap"
              >
                <Swords className="w-4 h-4" />
                BẮT ĐẦU TRẬN
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible Right Online Friends Drawer */}
        {drawerOpen && (
          <aside
            aria-label="Bạn bè đang trực tuyến"
            className="hidden lg:flex flex-col w-64 shrink-0 ca-glass-panel ca-chamfer-md overflow-hidden"
          >
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#f6d06b]/25">
              <span className="font-ca-display text-xs font-bold ca-gold-text tracking-wider">
                BẠN BÈ ONLINE ({FRIENDS_LIST.length})
              </span>
              <button
                type="button"
                aria-label="Thu gọn danh sách bạn bè"
                onClick={() => setDrawerOpen(false)}
                className="text-[#9ec5f0] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto ca-scrollbar p-2.5 flex flex-col gap-2">
              {FRIENDS_LIST.map((f) => {
                const inRoom = allies.some((a) => a?.id === f.id);
                return (
                  <div
                    key={f.id}
                    className="rounded-md border border-white/10 bg-[#071029]/85 p-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={f.img}
                        alt={f.name}
                        className="w-8 h-8 rounded object-cover object-top border border-[#38bdf8]/45 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-white truncate">{f.name}</div>
                        <div className="text-[9px] font-ca-hud text-[#6ee7b7]">{f.status}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={inRoom}
                      onClick={() => handleInviteFriend(f)}
                      className={`px-2 py-1 rounded text-[10px] font-ca-hud font-bold uppercase shrink-0 ${
                        inRoom
                          ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                          : 'bg-[#0284c7] hover:bg-[#38bdf8] text-white cursor-pointer'
                      }`}
                    >
                      {inRoom ? 'Đã vào' : 'Mời'}
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>
        )}
      </div>

      <CelestialToast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}
