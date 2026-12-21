'use client';

import { useState } from 'react';
import type { Category, Product } from '@/lib/types';
import { imageUrl } from '@/lib/images';
import { CATEGORY_ICON, ExternalIcon, ImageIcon, PinIcon, SearchIcon, StoreIcon } from './Icons';
import { Dialog } from './ui';

/** מה לחפש במפות כשמחפשים חנות פיזית לפי תחום */
const STORE_TYPE: Record<Category, string> = {
  'אינסטלציה': 'חנות אינסטלציה',
  'מיזוג': 'ציוד מיזוג אוויר',
  'חשמל': 'חנות חשמל',
};

export interface PastPurchase {
  when: string;
  note: string;
}

const enc = encodeURIComponent;

export function WhereToBuyDialog({
  product: p,
  past,
  onClose,
}: {
  product: Product;
  /** מנהל בלבד: הספקים שנרשמו במילויי מלאי קודמים */
  past?: PastPurchase[];
  onClose: () => void;
}) {
  const [q, setQ] = useState(p.name);
  const query = q.trim() || p.name;
  const photo = imageUrl(p.image_path);
  const thumb = imageUrl(p.image_path, 'thumb');
  const CatIcon = CATEGORY_ICON[p.category];

  const online: { href: string; title: string; sub: string; lens?: boolean }[] = [
    { href: `https://www.google.com/search?tbm=shop&q=${enc(query)}`, title: 'חנויות ומחירים בגוגל', sub: 'Google Shopping – מי מוכר ובכמה' },
    { href: `https://www.zap.co.il/search.aspx?keyword=${enc(query)}`, title: 'השוואת מחירים בזאפ', sub: 'zap.co.il' },
    { href: `https://www.google.com/search?q=${enc(query + ' מחיר')}`, title: 'חיפוש רגיל בגוגל', sub: `מחפש: ${query} מחיר` },
  ];
  if (photo) {
    online.unshift({ href: `https://lens.google.com/uploadbyurl?url=${enc(photo)}`, title: 'חיפוש לפי התמונה', sub: 'Google Lens מזהה את הפריט מהתמונה ומראה איפה מוכרים אותו', lens: true });
  }
  const nearby = [
    { href: `https://www.google.com/maps/search/?api=1&query=${enc(STORE_TYPE[p.category])}`, title: `${STORE_TYPE[p.category]} באזור`, sub: 'במפות, לפי המיקום שלך' },
    { href: `https://www.google.com/maps/search/?api=1&query=${enc(query)}`, title: 'חנויות שמוכרות את הפריט', sub: `במפות: ${query}` },
  ];

  return (
    <Dialog
      title={p.name}
      kicker="איפה קונים?"
      onClose={onClose}
      footer={<button type="button" className="btn btn-outline btn-lg grow" onClick={onClose}>סגירה</button>}
    >
      <div className="buy-head">
        <span className="thumb thumb-lg">
          {thumb ? <img src={thumb} alt="" /> : <CatIcon size={28} />}
        </span>
        <div className="field" style={{ flex: 1, minWidth: 0 }}>
          <label htmlFor="buyQ">מה לחפש</label>
          <div className="search">
            <SearchIcon size={18} />
            <input id="buyQ" type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {p.sku && !q.includes(p.sku) && (
            <button type="button" className="btn-link" style={{ alignSelf: 'flex-start', paddingInline: 0 }} onClick={() => setQ(`${q.trim()} ${p.sku}`)}>
              להוסיף את המק״ט <span className="mono" dir="ltr">{p.sku}</span>
            </button>
          )}
        </div>
      </div>

      <section className="buy-group" aria-labelledby="buy-online">
        <h3 id="buy-online"><StoreIcon size={18} /> חנויות באינטרנט</h3>
        <ul className="buy-links">
          {online.map((l, i) => (
            <li key={l.href}>
              <a href={l.href} target="_blank" rel="noreferrer" data-autofocus={i === 0 ? true : undefined}>
                {l.lens && <ImageIcon size={18} />}
                <span><b>{l.title}</b><small>{l.sub}</small></span>
                <ExternalIcon size={16} />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="buy-group" aria-labelledby="buy-near">
        <h3 id="buy-near"><PinIcon size={18} /> חנויות קרובות</h3>
        <ul className="buy-links">
          {nearby.map((l) => (
            <li key={l.href}>
              <a href={l.href} target="_blank" rel="noreferrer">
                <span><b>{l.title}</b><small>{l.sub}</small></span>
                <ExternalIcon size={16} />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {past && (
        <section className="buy-group" aria-labelledby="buy-past">
          <h3 id="buy-past">קנינו בעבר אצל</h3>
          {past.length > 0 ? (
            <ul className="buy-past">
              {past.map((x, i) => (
                <li key={i}><span>{x.note}</span><span className="muted tnum">{x.when}</span></li>
              ))}
            </ul>
          ) : (
            <p className="hint" style={{ margin: 0 }}>עוד לא נרשם ספק. במילוי מלאי הבא כתבו את שם הספק בשדה ״ספק / מספר חשבונית״, והוא יופיע כאן.</p>
          )}
        </section>
      )}
    </Dialog>
  );
}
