import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

/**
 * Vercel מפעיל את הנתיב הזה כל יום (ראו vercel.json).
 * Supabase בתוכנית החינמית משהה פרויקט אחרי 7 ימים בלי פעילות –
 * שאילתה קטנה אחת ביום מספיקה כדי שזה לא יקרה.
 * משתמשים במפתח הציבורי (anon): לא צריך הרשאות, רק שהבקשה תגיע למסד.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { error } = await supabase.from('weekly_reports').select('id', { head: true, count: 'exact' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
