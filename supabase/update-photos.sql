-- =====================================================================
-- עדכון: תמונות מוצרים
-- למי שכבר הריץ את schema.sql לפני העדכון הזה. מריצים פעם אחת:
-- Supabase → SQL Editor → New query → להדביק → Run
-- בטוח להריץ שוב – לא משנה כלום בפעם השנייה.
-- =====================================================================

alter table public.products add column if not exists image_path text;

grant update (category, name, sku, shelf, pack_size, price, min_units, archived, image_path)
  on public.products to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
