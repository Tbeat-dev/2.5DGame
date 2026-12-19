import { useState } from 'react';
import { Check, Coins, Gem, Sparkles } from 'lucide-react';
import {
  DEFAULT_SHOP_ITEMS,
  formatCompactNumber,
  type MobaProfileState,
  type ShopItem,
} from '../../game/mobaProfile';
import { CelestialPageHeader, CelestialToast } from './CelestialPrimitives';

interface ShopScreenProps {
  profile: MobaProfileState;
  onPurchase: (item: ShopItem) => { ok: true } | { ok: false; reason: 'owned' | 'insufficient' };
  onBack: () => void;
}

type ShopCategory = 'all' | 'featured' | 'skins' | 'bundles' | 'shards';

const CATEGORIES: { id: ShopCategory; label: string }[] = [
  { id: 'all', label: 'Tất Cả' },
  { id: 'featured', label: 'Nổi Bật' },
  { id: 'skins', label: 'Ngoại Trang' },
  { id: 'bundles', label: 'Gói Quà' },
  { id: 'shards', label: 'Mảnh Tinh Tú' },
];

export function ShopScreen({ profile, onPurchase, onBack }: ShopScreenProps) {
  const [category, setCategory] = useState<ShopCategory>('all');
  const [toast, setToast] = useState<string | null>(null);

  const items =
    category === 'all'
      ? DEFAULT_SHOP_ITEMS
      : DEFAULT_SHOP_ITEMS.filter((i) => i.category === category);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2400);
  };

  return (
    <div
      data-testid="shop-screen"
      className="fixed inset-0 z-10 overflow-hidden bg-[#070b1d] text-[#f8f5ec] font-ca-body select-none flex flex-col"
    >
      <img
        src="/ui/celestial/shop/bg.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-50 blur-[2px] scale-105 z-0"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 60% 45%, rgba(246,208,107,0.12) 0%, rgba(16,28,72,0.52) 55%, rgba(6,9,24,0.92) 100%)',
        }}
      />

      <CelestialPageHeader
        title="CỬA HÀNG TINH QUANG"
        subtitle={`Mảnh tinh tú hiện có: ${profile.currencies.shards}`}
        onBack={onBack}
        currencies={profile.currencies}
      />

      <div className="relative z-20 flex-1 min-h-0 flex flex-col gap-3 px-3 sm:px-6 pb-4 overflow-hidden">
        {/* Category Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto ca-scrollbar pb-1 shrink-0">
          {CATEGORIES.map((cat) => {
            const active = cat.id === category;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`shop-cat-${cat.id}`}
                onClick={() => setCategory(cat.id)}
                className={`ca-chamfer-sm px-4 py-1.5 text-xs font-ca-hud font-bold uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-gradient-to-r from-[#f6d06b]/35 to-[#d6a13b]/25 border-[#fff1b8] text-[#fff8d6]'
                    : 'bg-[#08122b]/85 border-white/15 text-[#b5c6e0] hover:border-[#f6d06b]/60'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Item Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto ca-scrollbar pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 pb-2">
            {items.map((item) => {
              const isConsumable = item.category === 'bundles' || item.category === 'shards';
              const owned = !isConsumable && profile.ownedShopItemIds.includes(item.id);
              const rarityColor =
                item.rarity === 'SSR'
                  ? 'from-[#f6d06b] to-[#fb7185] text-[#1c0f02]'
                  : item.rarity === 'SR'
                  ? 'from-[#c084fc] to-[#38bdf8] text-white'
                  : item.rarity === 'GÓI'
                  ? 'from-[#34d399] to-[#0284c7] text-white'
                  : 'from-[#60a5fa] to-[#818cf8] text-white';

              return (
                <div
                  key={item.id}
                  data-testid={`shop-item-${item.id}`}
                  className="ca-glass-panel ca-chamfer-md overflow-hidden flex flex-col group"
                >
                  <div className="relative h-44 sm:h-48 overflow-hidden bg-[#060b1d]">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#060b1d] via-transparent to-transparent" />
                    <span
                      className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-gradient-to-r ${rarityColor} font-ca-hud text-[10px] font-extrabold uppercase tracking-wider shadow`}
                    >
                      {item.rarity}
                    </span>
                    {item.badge && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#fb3758] font-ca-hud text-[10px] font-extrabold text-white shadow">
                        {item.badge}
                      </span>
                    )}
                    {item.bonusText && (
                      <span className="absolute bottom-2 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#07152e]/90 border border-[#f6d06b]/50 font-ca-hud text-[10px] font-bold text-[#fff1b8]">
                        <Sparkles className="w-3 h-3" />
                        {item.bonusText}
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="font-ca-display text-sm font-bold text-white leading-snug">
                        {item.name}
                      </h3>
                      <p className="text-[11px] text-[#b4c6df] mt-0.5 leading-relaxed">
                        {item.subtitle}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={owned}
                      onClick={() => {
                        const res = onPurchase(item);
                        if (res.ok) {
                          notify(`Đã mua thành công "${item.name}"!`);
                        } else if (res.reason === 'owned') {
                          notify(`Bạn đã sở hữu "${item.name}".`);
                        } else {
                          notify(
                            item.currency === 'gold'
                              ? 'Không đủ Vàng để mua vật phẩm này.'
                              : 'Không đủ Kim Cương để mua vật phẩm này.'
                          );
                        }
                      }}
                      className={`ca-chamfer-sm w-full py-2 flex items-center justify-center gap-1.5 font-ca-hud text-xs font-extrabold uppercase tracking-wider ${
                        owned
                          ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 cursor-default'
                          : 'ca-cta-gold cursor-pointer'
                      }`}
                    >
                      {owned ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>ĐÃ SỞ HỮU</span>
                        </>
                      ) : (
                        <>
                          {item.currency === 'gold' ? (
                            <Coins className="w-3.5 h-3.5" />
                          ) : (
                            <Gem className="w-3.5 h-3.5" />
                          )}
                          <span>{formatCompactNumber(item.price)}</span>
                          {item.originalPrice && (
                            <span className="line-through opacity-60 text-[10px] ml-1">
                              {formatCompactNumber(item.originalPrice)}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <CelestialToast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}
