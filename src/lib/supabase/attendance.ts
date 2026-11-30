import type { Status } from '../../domain/attendance/metrics';
import { supabase } from './client';

export type Term = { id: string; label: string; starts_on: string; ends_on: string };
export type Subject = { id: string; term_id: string; code: string; name: string };
export type ClassSession = { id: string; subject_id: string; starts_at: string; status: Status };
export type Attendance = { terms: Term[]; subjects: Subject[]; sessions: ClassSession[]; target: number };

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

async function pages<Row>(fetchPage: (from: number, to: number) => PromiseLike<{
  data: Row[] | null;
  error: { message: string } | null;
}>) {
  const rows: Row[] = [];
  const size = 200;
  for (let from = 0; ; from += size) {
    const result = await fetchPage(from, from + size - 1);
    if (result.error) throw new Error(result.error.message);
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < size) return rows;
  }
}

export async function loadAttendance(): Promise<Attendance> {
  const db = client();
  const [terms, subjects, sessions, settings] = await Promise.all([
    pages<Term>((from, to) => db.from('terms').select('id,label,starts_on,ends_on').order('starts_on', { ascending: false }).order('id').range(from, to)),
    pages<Subject>((from, to) => db.from('subjects').select('id,term_id,code,name').order('name').order('id').range(from, to)),
    pages<ClassSession>((from, to) => db.from('class_sessions').select('id,subject_id,starts_at,status').order('starts_at', { ascending: false }).order('id').range(from, to)),
    db.from('student_settings').select('target_pct').maybeSingle(),
  ]);
  if (settings.error) throw new Error(settings.error.message);
  return { terms, subjects, sessions, target: settings.data?.target_pct ?? 85 };
}

export async function addTerm(term: Omit<Term, 'id'>) {
  const { data, error } = await client().from('terms').insert(term).select('id,label,starts_on,ends_on').single();
  if (error) throw new Error(error.message);
  return data as Term;
}

export async function addSubject(subject: Omit<Subject, 'id'>) {
  const { data, error } = await client().from('subjects').insert(subject).select('id,term_id,code,name').single();
  if (error) throw new Error(error.code === '23505' ? 'That subject code already exists in this term.' : error.message);
  return data as Subject;
}

export async function addSession(session: Omit<ClassSession, 'id'>) {
  const { data, error } = await client().from('class_sessions').insert(session).select('id,subject_id,starts_at,status').single();
  if (error) throw new Error(error.code === '23505' ? 'This period already exists. Update its status in Class history.' : error.message);
  return data as ClassSession;
}

export async function updateStatus(id: string, status: Status) {
  const { error } = await client().from('class_sessions').update({ status }).eq('id', id).select('id').single();
  if (error) throw new Error(error.message);
}

export async function saveTarget(studentId: string, target: number) {
  const settings = client().from('student_settings');
  const { error } = await settings.upsert({ target_pct: target }, { onConflict: 'student_id', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  const result = await settings.update({ target_pct: target }).eq('student_id', studentId).select('student_id').single();
  if (result.error) throw new Error(result.error.message);
}
