'use server';

import { randomInt, randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { CATEGORIES, type ActionResult, type Category } from '@/lib/types';
import { isValidUsername, usernameToEmail } from '@/lib/format';
import { IMAGE_BUCKET, thumbPath } from '@/lib/images';

async function requireManager() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('צריך להתחבר מחדש');
  const { data: profile } = await supabase.from('profiles').select('id, role, active').eq('id', user.id).single();
  if (!profile || profile.role !== 'manager' || !profile.active) throw new Error('פעולה למנהל בלבד');
  return { supabase, me: profile.id as string };
}

async function run(fn: () => Promise<string>): Promise<ActionResult> {
  try {
    const message = await fn();
    revalidatePath('/manager');
    revalidatePath('/employee');
    return { ok: true, message };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'משהו השתבש' };
  }
}

function tempPassword() {
  const words = ['mazgan', 'kerur', 'tzinor', 'kvel', 'migan', 'ventil', 'mafsek', 'sheker'];
  return `${words[randomInt(words.length)]}-${randomInt(1000, 9999)}-${randomInt(10, 99)}`;
}

export interface ProductInput {
  id?: number;
  category: Category;
  name: string;
  sku: string;
  shelf: string;
  pack_size: number;
  price: number;
  min_units: number;
  initial_units?: number;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE = 4 * 1024 * 1024;

function pickImage(media: FormData | undefined, key: string) {
  const f = media?.get(key);
  if (!f || typeof f === 'string' || f.size === 0) return null;
  if (!IMAGE_TYPES.includes(f.type)) throw new Error('התמונה צריכה להיות JPG, PNG או WEBP');
  if (f.size > MAX_IMAGE) throw new Error('התמונה גדולה מדי (עד 4MB)');
  return f;
}

/** מחליף או מסיר את התמונה של מוצר. העלאה דרך service role – רק אחרי requireManager. */
async function applyImage(supabase: Awaited<ReturnType<typeof createClient>>, productId: number, media?: FormData) {
  const image = pickImage(media, 'image');
  const thumb = pickImage(media, 'thumb');
  const remove = media?.get('removeImage') === '1';
  if (!image && !remove) return;

  const { data: current, error: readErr } = await supabase.from('products').select('image_path').eq('id', productId).single();
  if (readErr) throw new Error(readErr.code === '42703' ? 'צריך להריץ קודם את עדכון מסד הנתונים לתמונות (supabase/update-photos.sql)' : readErr.message);
  const old = current?.image_path as string | null;
  const storage = createAdminClient().storage.from(IMAGE_BUCKET);

  let path: string | null = null;
  if (image) {
    path = `${productId}/${randomUUID()}.jpg`;
    const up = await storage.upload(path, image, { contentType: image.type, cacheControl: '31536000' });
    if (up.error) throw new Error('העלאת התמונה נכשלה: ' + up.error.message);
    const upT = await storage.upload(thumbPath(path), thumb ?? image, { contentType: (thumb ?? image).type, cacheControl: '31536000' });
    if (upT.error) {
      await storage.remove([path]);
      throw new Error('העלאת התמונה נכשלה: ' + upT.error.message);
    }
  }

  const { error } = await supabase.from('products').update({ image_path: path }).eq('id', productId);
  if (error) {
    if (path) await storage.remove([path, thumbPath(path)]);
    throw new Error(error.message);
  }
  if (old) await storage.remove([old, thumbPath(old)]);
}

export async function saveProduct(input: ProductInput, media?: FormData): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireManager();
    const name = input.name.trim();
    const shelf = input.shelf.trim().toUpperCase();
    if (!name) throw new Error('צריך שם מוצר');
    if (!shelf) throw new Error('צריך מספר מדף');
    if (!CATEGORIES.includes(input.category)) throw new Error('תחום לא תקין');
    const pack = Math.max(1, Math.floor(input.pack_size || 1));
    const row = {
      category: input.category,
      name,
      sku: input.sku.trim() || null,
      shelf,
      pack_size: pack,
      price: Math.max(0, Number(input.price) || 0),
      min_units: Math.max(0, Math.floor(input.min_units || 0)),
    };

    if (input.id) {
      const { error } = await supabase.from('products').update(row).eq('id', input.id);
      if (error) throw new Error(error.code === '23505' ? 'המק״ט הזה כבר קיים' : error.message);
      await applyImage(supabase, input.id, media);
      return `עודכן: ${name}`;
    }

    const { data, error } = await supabase.from('products').insert(row).select('id').single();
    if (error) throw new Error(error.code === '23505' ? 'המק״ט הזה כבר קיים' : error.message);
    const units = Math.floor(input.initial_units || 0);
    if (units > 0) {
      const { error: e2 } = await supabase.rpc('restock_product', { p_product_id: data.id, p_units: units, p_note: 'מלאי פתיחה' });
      if (e2) throw new Error(e2.message);
    }
    try {
      await applyImage(supabase, data.id, media);
    } catch (e) {
      // המוצר כבר נשמר – לא מחזירים שגיאה, אחרת לחיצה נוספת על ״הוספה״ תיצור אותו פעמיים
      return `נוסף: ${name} – אבל התמונה לא נשמרה (${e instanceof Error ? e.message : 'שגיאה'}). אפשר להוסיף אותה מ״עריכה״.`;
    }
    return `נוסף ל${row.category}: ${name}`;
  });
}

export async function archiveProduct(id: number, archived: boolean): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireManager();
    const { error } = await supabase.from('products').update({ archived }).eq('id', id);
    if (error) throw new Error(error.message);
    return archived ? 'המוצר הוסר מהקטלוג (ההיסטוריה נשמרת)' : 'המוצר הוחזר לקטלוג';
  });
}

export async function restock(productId: number, units: number, note: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireManager();
    const { error } = await supabase.rpc('restock_product', { p_product_id: productId, p_units: units, p_note: note.slice(0, 200) });
    if (error) throw new Error(error.message);
    return 'המלאי עודכן';
  });
}

export async function takeFor(productId: number, units: number, note: string, userId: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireManager();
    const { error } = await supabase.rpc('take_product', {
      p_product_id: productId,
      p_units: units,
      p_note: note.slice(0, 200),
      p_for_user: userId,
    });
    if (error) throw new Error(error.message);
    return 'הלקיחה נרשמה';
  });
}

export async function createUser(fullName: string, username: string, role: 'employee' | 'manager'): Promise<ActionResult & { password?: string }> {
  let password = '';
  const res = await run(async () => {
    await requireManager();
    const u = username.trim().toLowerCase();
    if (!fullName.trim()) throw new Error('צריך שם מלא');
    if (!isValidUsername(u)) throw new Error('שם משתמש: אותיות באנגלית, מספרים, נקודה או מקף (לפחות 2 תווים)');
    const admin = createAdminClient();
    const { data: exists } = await admin.from('profiles').select('id').eq('username', u).maybeSingle();
    if (exists) throw new Error('שם המשתמש הזה כבר תפוס');
    password = tempPassword();
    const { data, error } = await admin.auth.admin.createUser({ email: usernameToEmail(u), password, email_confirm: true });
    if (error || !data.user) throw new Error('יצירת המשתמש נכשלה: ' + (error?.message ?? ''));
    const { error: e2 } = await admin.from('profiles').insert({ id: data.user.id, username: u, full_name: fullName.trim(), role });
    if (e2) {
      await admin.auth.admin.deleteUser(data.user.id);
      throw new Error('יצירת המשתמש נכשלה: ' + e2.message);
    }
    return `נוצר משתמש: ${u}`;
  });
  return res.ok ? { ...res, password } : res;
}

export async function resetPassword(userId: string): Promise<ActionResult & { password?: string }> {
  let password = '';
  const res = await run(async () => {
    await requireManager();
    password = tempPassword();
    const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password });
    if (error) throw new Error(error.message);
    return 'נוצרה סיסמה זמנית';
  });
  return res.ok ? { ...res, password } : res;
}

export async function setActive(userId: string, active: boolean): Promise<ActionResult> {
  return run(async () => {
    const { me } = await requireManager();
    if (userId === me && !active) throw new Error('אי אפשר להשבית את עצמך');
    const admin = createAdminClient();
    const { error } = await admin.from('profiles').update({ active }).eq('id', userId);
    if (error) throw new Error(error.message);
    await admin.auth.admin.updateUserById(userId, { ban_duration: active ? 'none' : '876000h' });
    return active ? 'המשתמש הופעל מחדש' : 'המשתמש הושבת – הוא לא יוכל להיכנס';
  });
}
