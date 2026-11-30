import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ActivityIndicator, AppState, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { indiaPeriod, statuses, summarize } from '../domain/attendance/metrics';
import type { Status } from '../domain/attendance/metrics';
import * as api from '../lib/supabase/attendance';
import type { Attendance, ClassSession } from '../lib/supabase/attendance';
import { supabase } from '../lib/supabase/client';

const periodFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
});
const year = Number(new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(new Date()));
const sample: Attendance = {
  terms: [{ id: 'term', label: 'Sample semester', starts_on: `${year}-01-01`, ends_on: `${year}-12-31` }],
  subjects: [{ id: 'english', term_id: 'term', code: 'ENG', name: 'English' },
    { id: 'business', term_id: 'term', code: 'BUS', name: 'Business Communication' }],
  sessions: Array.from({ length: 12 }, (_, i) => ({
    id: String(i), subject_id: i < 10 ? 'english' : 'business',
    starts_at: new Date(Date.UTC(year, 0, 12 - i, 4)).toISOString(),
    status: i === 2 || i === 6 ? 'absent' : 'present',
  })),
  target: 85,
};

function Button({ label, onPress, disabled, selected = true }: {
  label: string; onPress: () => void; disabled?: boolean; selected?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[styles.button, !selected && styles.secondary, disabled && styles.disabled]}>
    <Text style={[styles.buttonText, !selected && styles.secondaryText]}>{label}</Text>
  </Pressable>;
}

function Field({ label, value, set, placeholder, numeric = false }: {
  label: string; value: string; set: (value: string) => void; placeholder?: string; numeric?: boolean;
}) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={set}
      autoCapitalize="none" autoCorrect={false} keyboardType={numeric ? 'numeric' : label === 'Email' ? 'email-address' : 'default'}
      placeholder={placeholder} placeholderTextColor="#646d80" style={styles.input} />
  </View>;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.card}><Text accessibilityRole="header" style={styles.heading}>{title}</Text>{children}</View>;
}

function StatusOptions({ value, set, disabled }: { value: Status; set: (next: Status) => void; disabled?: boolean }) {
  return <View style={styles.row}>{statuses.map(status => <Button key={status}
    label={status[0].toUpperCase() + status.slice(1)} selected={status === value}
    disabled={disabled} onPress={() => set(status)} />)}</View>;
}

function Summary({ sessions, target, projection = false }: { sessions: ClassSession[]; target: number; projection?: boolean }) {
  const result = summarize(sessions, target);
  if (result.percent === null) return <Text style={styles.muted}>No attendance recorded.</Text>;
  return <>
    <Text style={styles.metric}>{result.percent.toFixed(2)}%</Text>
    <Text style={styles.muted}>{result.present} of {result.held} held classes attended · {target}% target</Text>
    {projection && <Text style={styles.body}>{result.needed === null
      ? 'Past absences make 100% unreachable this term.'
      : result.needed === 0 ? 'Target met.'
      : `Attend the next ${result.needed} consecutive ${result.needed === 1 ? 'class' : 'classes'} to reach your target.`}</Text>}
  </>;
}

function SignIn({ openDemo }: { openDemo: () => void }) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    if (!supabase || busy) return;
    const address = email.trim();
    if (!sentTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = sentTo
        ? await supabase.auth.verifyOtp({ email: sentTo, token: code.trim(), type: 'email' })
        : await supabase.auth.signInWithOtp({ email: address });
      if (result.error) throw result.error;
      if (!sentTo) setSentTo(address);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return <Card title="Your attendance, in one place">
    {supabase ? <>
      {sentTo ? <>
        <Text style={styles.body}>Enter the one-time code sent to {sentTo}.</Text>
        <Field label="Email code" value={code} set={setCode} numeric />
      </> : <Field label="Email" value={email} set={setEmail} placeholder="you@example.com" />}
      <View style={styles.row}>
        <Button label={sentTo ? 'Verify code' : 'Send sign-in code'} disabled={busy || (!!sentTo && !code.trim())} onPress={() => void submit()} />
        {!!sentTo && <Button label="Change email or resend" selected={false} disabled={busy} onPress={() => {
          setSentTo(''); setCode(''); setError('');
        }} />}
      </View>
    </> : <Text style={styles.body}>Try the tracker with sample classes.</Text>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <View style={styles.row}><Button label="Try demo" selected={false} disabled={busy} onPress={openDemo} /></View>
  </Card>;
}

function Dashboard({ session, leaveDemo }: { session: Session | null; leaveDemo: () => void }) {
  const [data, setData] = useState<Attendance | null>(session ? null : sample);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [termId, setTermId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termName, setTermName] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [period, setPeriod] = useState('');
  const [status, setStatus] = useState<Status>('present');
  const [targetText, setTargetText] = useState('');
  const [editing, setEditing] = useState('');
  const [showSetup, setShowSetup] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(20);
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    api.loadAttendance().then(next => { if (active) setData(next); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [userId]);

  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong. Try again.'); }
    finally { setBusy(false); }
  }

  function createTerm() {
    const label = termName.trim();
    if (!label || label.length > 100 || !indiaPeriod(start + ' 00:00') || !indiaPeriod(end + ' 00:00') || end < start) {
      setError('Enter a term name (up to 100 characters) and valid start and end dates in order.');
      return;
    }
    const values = { label, starts_on: start, ends_on: end };
    void perform(async () => {
      const row = userId ? await api.addTerm(values) : { ...values, id: String(Date.now()) };
      setData(current => current && { ...current, terms: [row, ...current.terms] });
      setTermId(row.id); setSubjectId(''); setTermName(''); setStart(''); setEnd('');
    });
  }

  function createSubject(currentTermId: string) {
    const values = { term_id: currentTermId, code: code.trim().toUpperCase(), name: name.trim() };
    if (!values.code || values.code.length > 32 || !values.name || values.name.length > 100) {
      setError('Enter a subject code (up to 32 characters) and a name (up to 100 characters).');
      return;
    }
    if (data?.subjects.some(row => row.term_id === currentTermId && row.code === values.code)) {
      setError('That subject code already exists in this term.');
      return;
    }
    void perform(async () => {
      const row = userId ? await api.addSubject(values) : { ...values, id: String(Date.now()) };
      setData(current => current && { ...current, subjects: [...current.subjects, row] });
      setSubjectId(row.id); setCode(''); setName(''); setShowSetup(false);
    });
  }

  function recordClass(currentSubjectId: string) {
    const startsAt = indiaPeriod(period.trim());
    if (!startsAt) {
      setError('Enter a valid class date and time in YYYY-MM-DD HH:MM format (India time).');
      return;
    }
    if (data?.sessions.some(row => row.subject_id === currentSubjectId && Date.parse(row.starts_at) === Date.parse(startsAt))) {
      setError('This period already exists. Update its status in Class history.');
      return;
    }
    const values = { subject_id: currentSubjectId, starts_at: startsAt, status };
    void perform(async () => {
      const row = userId ? await api.addSession(values) : { ...values, id: String(Date.now()) };
      setData(current => current && { ...current, sessions: [row, ...current.sessions] });
      setPeriod('');
    });
  }

  function changeStatus(id: string, next: Status) {
    void perform(async () => {
      if (userId) await api.updateStatus(id, next);
      setData(current => current && { ...current, sessions: current.sessions.map(row => row.id === id ? { ...row, status: next } : row) });
      setEditing('');
    });
  }

  function updateTarget() {
    const target = Number(targetText);
    if (!Number.isInteger(target) || target < 1 || target > 100) {
      setError('Enter a whole percentage from 1 to 100.');
      return;
    }
    void perform(async () => {
      if (userId) await api.saveTarget(userId, target);
      setData(current => current && { ...current, target });
      setTargetText('');
    });
  }

  const term = data?.terms.find(row => row.id === termId) ?? data?.terms[0];
  const subjects = data?.subjects.filter(row => row.term_id === term?.id) ?? [];
  const subject = subjects.find(row => row.id === subjectId) ?? subjects[0];
  const subjectIds = new Set(subjects.map(row => row.id));
  const allSessions = data?.sessions.filter(row => subjectIds.has(row.subject_id)) ?? [];
  const sessions = allSessions.filter(row => row.subject_id === subject?.id)
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));

  return <>
    <View style={styles.topline}>
      <Text style={styles.muted}>{session ? session.user.email : 'Demo · changes reset when you exit'}</Text>
      <Button label={session ? 'Sign out' : 'Exit demo'} disabled={busy} selected={false} onPress={() => {
        if (!session) { leaveDemo(); return; }
        void perform(async () => {
          const result = await supabase?.auth.signOut({ scope: 'local' });
          if (result?.error) throw result.error;
        });
      }} />
    </View>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!data ? <Card title={error ? 'Could not load attendance' : 'Loading your attendance'}>
      {error ? <Button label="Retry" disabled={busy} onPress={() => void perform(async () => setData(await api.loadAttendance()))} />
        : <ActivityIndicator />}
    </Card> : <>
      <Card title={term ? 'Term overview' : 'Create your first term'}>
        {!!term && <>
          <View style={styles.row}>{data.terms.map(row => <Button key={row.id} label={row.label}
            selected={term.id === row.id} onPress={() => { setTermId(row.id); setSubjectId(''); setEditing(''); setHistoryLimit(20); }} />)}</View>
          <Summary sessions={allSessions} target={data.target} />
          <View style={styles.row}>
            <Button label="Refresh" selected={false} disabled={busy || !userId} onPress={() => void perform(async () => setData(await api.loadAttendance()))} />
            <Button label={showSetup ? 'Hide setup' : 'Manage terms and subjects'} selected={false}
              onPress={() => setShowSetup(!showSetup)} />
          </View>
        </>}
        {(!term || showSetup) && <>
          <Field label="New term name" value={termName} set={setTermName} />
          <View style={styles.row}>
            <Field label="Start date" value={start} set={setStart} placeholder="YYYY-MM-DD" />
            <Field label="End date" value={end} set={setEnd} placeholder="YYYY-MM-DD" />
          </View>
          <View style={styles.row}><Button label="Add term" disabled={busy} onPress={createTerm} /></View>
        </>}
      </Card>
      {!!term && (!subject || showSetup) && <Card title={subject ? 'Add a subject' : 'Create your first subject'}>
        <View style={styles.row}>
          <Field label="Subject code" value={code} set={setCode} placeholder="ENG" />
          <Field label="Subject name" value={name} set={setName} placeholder="English" />
        </View>
        <View style={styles.row}><Button label="Add subject" disabled={busy} onPress={() => createSubject(term.id)} /></View>
      </Card>}
      {!!subject && <>
        <Card title="Subject attendance">
          <View style={styles.row}>{subjects.map(row => <Button key={row.id} label={row.name} selected={row.id === subject.id}
            onPress={() => { setSubjectId(row.id); setEditing(''); setHistoryLimit(20); }} />)}</View>
          <Summary sessions={sessions} target={data.target} projection />
        </Card>
        <Card title="Mark a class">
          <Field label="Class date and time (IST)" value={period} set={setPeriod} placeholder="YYYY-MM-DD HH:MM" />
          <StatusOptions value={status} set={setStatus} />
          <View style={styles.row}><Button label="Save class" disabled={busy} onPress={() => recordClass(subject.id)} /></View>
        </Card>
        <Card title="Class history">
          {sessions.length === 0 && <Text style={styles.muted}>No classes added for this subject.</Text>}
          {sessions.slice(0, historyLimit).map(row => <View key={row.id} style={styles.history}>
            <View style={styles.topline}>
              <View><Text style={styles.label}>{periodFormat.format(new Date(row.starts_at))}</Text>
                <Text style={styles.status}>{row.status}</Text></View>
              <Button label={editing === row.id ? 'Close' : 'Edit status'} selected={false} disabled={busy}
                onPress={() => setEditing(editing === row.id ? '' : row.id)} />
            </View>
            {editing === row.id && <StatusOptions value={row.status} disabled={busy} set={next => changeStatus(row.id, next)} />}
          </View>)}
          {sessions.length > historyLimit && <Button label="Show more classes" selected={false} onPress={() => setHistoryLimit(historyLimit + 20)} />}
        </Card>
      </>}
      <Card title="Attendance target">
        <Field label="Target percentage" value={targetText} set={setTargetText} placeholder={String(data.target)} numeric />
        <View style={styles.row}><Button label="Save target" disabled={busy || !targetText} onPress={updateTarget} /></View>
      </Card>
    </>}
  </>;
}

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    if (Platform.OS === 'web') return () => data.subscription.unsubscribe();
    function handleState(state: string) {
      if (state === 'active') void client!.auth.startAutoRefresh();
      else void client!.auth.stopAutoRefresh();
    }
    handleState(AppState.currentState);
    const listener = AppState.addEventListener('change', handleState);
    return () => {
      listener.remove();
      data.subscription.unsubscribe();
      void client.auth.stopAutoRefresh();
    };
  }, []);

  return <SafeAreaView style={styles.screen}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.brand}>Better-kp</Text>
        {!ready ? <ActivityIndicator /> : session || demo
          ? <Dashboard key={session?.user.id ?? 'demo'} session={session} leaveDemo={() => setDemo(false)} />
          : <SignIn openDemo={() => setDemo(true)} />}
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#eef1f7' },
  scroll: { paddingHorizontal: 16, paddingVertical: 24 },
  container: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 16 },
  brand: { color: '#151e35', fontSize: 36, fontWeight: '800', letterSpacing: -1 },
  card: { backgroundColor: '#fff', borderColor: '#dce2ed', borderWidth: 1, borderRadius: 18, padding: 18, gap: 12 },
  heading: { fontSize: 22, fontWeight: '700', color: '#151e35' },
  metric: { color: '#253f9c', fontSize: 38, fontWeight: '800' },
  body: { color: '#29354a', fontSize: 15, lineHeight: 22 },
  muted: { color: '#4f5b70', fontSize: 14, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  topline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  button: { backgroundColor: '#314bb0', borderRadius: 10, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  secondary: { backgroundColor: '#e9edfa' },
  disabled: { opacity: 0.55 },
  buttonText: { fontWeight: '700', color: '#fff' },
  secondaryText: { color: '#283c86' },
  field: { minWidth: 136, flexGrow: 1, gap: 5, maxWidth: '100%' },
  label: { color: '#26324a', fontWeight: '600' },
  input: { color: '#151e35', backgroundColor: '#f7f8fb', borderColor: '#c8d1e1', borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 44 },
  history: { borderTopWidth: 1, borderColor: '#e6eaf1', paddingTop: 10, gap: 8 },
  status: { color: '#4f5b70', textTransform: 'capitalize' },
  error: { backgroundColor: '#fde9e8', color: '#8c2520', borderRadius: 10, padding: 12 },
});
