// みんなのあかちゃん — ネイティブアプリ本体
// 3D赤ちゃん・タイムライン投稿・成長アルバムを1画面にまとめている。

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, RefreshControl,
  ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import BabyView from './src/baby3d/BabyView';
import { fetchHistory, fetchPosts, fetchState, submitPost } from './src/api';

const C = {
  bg: '#17131f',
  panel: '#221c2e',
  panelSoft: '#2b2440',
  text: '#efe9f4',
  dim: '#a99cbb',
  accent: '#ff9ab8',
  accent2: '#9ad5ff',
  border: '#3a3152',
};

const STAT_LABELS = [
  ['cuteness', 'かわいさ', '#ff9ab8'],
  ['creepiness', 'ぶきみさ', '#9b6bd4'],
  ['vitality', 'げんき', '#ffcf6e'],
  ['chaos', 'こんとん', '#6fdcae'],
];

export default function App() {
  const [state, setState] = useState(null);
  const [posts, setPosts] = useState([]);
  const [history, setHistory] = useState([]);
  const [preview, setPreview] = useState(null); // アルバムで選んだ過去の姿
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [countdown, setCountdown] = useState('--:--');
  const offsetRef = useRef(0);
  const nextTickRef = useRef(null);

  const loadAll = useCallback(async () => {
    try {
      const [s, p, h] = await Promise.all([fetchState(), fetchPosts(), fetchHistory()]);
      offsetRef.current = s.serverTime - Date.now();
      nextTickRef.current = s.nextTickAt;
      setState(s);
      setPosts(p.posts);
      setHistory(h.history);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    loadAll();
    const poll = setInterval(loadAll, 20 * 1000);
    return () => clearInterval(poll);
  }, [loadAll]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!nextTickRef.current) return;
      const remain = nextTickRef.current - (Date.now() + offsetRef.current);
      if (remain <= 0) {
        setCountdown('へんかちゅう…');
        return;
      }
      const mTotal = Math.floor(remain / 60000);
      const s = Math.floor((remain % 60000) / 1000);
      setCountdown(`${String(mTotal).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  }, [loadAll]);

  const onSubmit = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      const result = await submitPost(name.trim(), trimmed);
      setText('');
      setFeedback(result.feedback);
      setTimeout(() => setFeedback(''), 6000);
      const p = await fetchPosts();
      setPosts(p.posts);
    } catch (e) {
      setFeedback(e.message);
    } finally {
      setSending(false);
    }
  }, [name, text, sending]);

  const baby = state?.baby;
  const appearance = preview ? preview.appearance : baby?.appearance;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.accent} />}
      >
        <Text style={styles.title}>👶 みんなのあかちゃん</Text>
        <Text style={styles.tagline}>みんなの ことばを たべて そだつ。なにに なるかは だれも しらない。</Text>

        {error && <Text style={styles.error}>サーバーに つながらない… ({error})</Text>}

        {/* ---- 3D 赤ちゃん ---- */}
        <View style={styles.babyPanel}>
          {baby ? (
            <>
              <View style={styles.metaRow}>
                <View style={styles.stageBadge}>
                  <Text style={styles.stageText}>{preview ? preview.stage : baby.stage}</Text>
                </View>
                <Text style={styles.ageText}>
                  {preview
                    ? new Date(preview.time).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' の すがた'
                    : `せいご ${baby.age} じかん`}
                </Text>
              </View>
              <View style={styles.canvasBox}>
                {appearance && <BabyView appearance={appearance} />}
              </View>
              {preview ? (
                <TouchableOpacity style={styles.backButton} onPress={() => setPreview(null)}>
                  <Text style={styles.buttonText}>いまの すがたに もどる</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <Text style={styles.mood}>{baby.mood}</Text>
                  <View style={styles.changes}>
                    {(baby.lastChanges || []).map((c, i) => (
                      <Text key={i} style={styles.changeItem}>✧ {c}</Text>
                    ))}
                  </View>
                  <View style={styles.countdownRow}>
                    <Text style={styles.dimText}>つぎの へんかまで </Text>
                    <Text style={styles.countdown}>{countdown}</Text>
                  </View>
                  <View style={styles.stats}>
                    {STAT_LABELS.map(([key, label, color]) => (
                      <View key={key} style={styles.statRow}>
                        <Text style={styles.statLabel}>{label}</Text>
                        <View style={styles.barBg}>
                          <View style={[styles.barFill, {
                            width: `${Math.round(baby.stats[key])}%`, backgroundColor: color,
                          }]} />
                        </View>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </>
          ) : (
            <ActivityIndicator color={C.accent} style={{ margin: 40 }} />
          )}
        </View>

        {/* ---- 投稿フォーム ---- */}
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>ことばを あげる</Text>
          <Text style={styles.hint}>きぶん・ひとりごと・つぶやき、なんでもOK。ことばが あかちゃんの えいようになる。</Text>
          <TextInput
            style={styles.input}
            placeholder="なまえ (にんい)"
            placeholderTextColor={C.dim}
            value={name}
            onChangeText={setName}
            maxLength={20}
          />
          <TextInput
            style={[styles.input, styles.textarea]}
            placeholder="いま どんな きぶん?"
            placeholderTextColor={C.dim}
            value={text}
            onChangeText={setText}
            maxLength={200}
            multiline
          />
          {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
          <TouchableOpacity
            style={[styles.button, sending && { opacity: 0.5 }]}
            onPress={onSubmit}
            disabled={sending}
          >
            <Text style={styles.buttonText}>ことばを あげる</Text>
          </TouchableOpacity>
        </View>

        {/* ---- タイムライン ---- */}
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>タイムライン</Text>
          {posts.map((p) => (
            <View key={p.id} style={styles.postItem}>
              <View style={styles.postHead}>
                <Text style={styles.postName}>{p.name}</Text>
                <Text style={styles.postTime}>
                  {new Date(p.time).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
              <Text style={styles.postText}>{p.text}</Text>
              {p.analysis?.matched?.length > 0 && (
                <View style={styles.tagRow}>
                  {p.analysis.matched.slice(0, 5).map((wd, i) => (
                    <Text key={i} style={styles.tag}>{wd}</Text>
                  ))}
                </View>
              )}
            </View>
          ))}
          {posts.length === 0 && <Text style={styles.hint}>まだ だれも はなしかけていない。</Text>}
        </View>

        {/* ---- 成長アルバム ---- */}
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>せいちょう アルバム</Text>
          <Text style={styles.hint}>1じかんごとの きろく。タップすると その ときの すがたを 3Dで みられる。</Text>
          <FlatList
            horizontal
            data={history}
            keyExtractor={(h) => String(h.time)}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.albumItem, preview?.time === item.time && styles.albumItemActive]}
                onPress={() => setPreview(item)}
              >
                <Text style={styles.albumStage}>{item.stage}</Text>
                <Text style={styles.albumTime}>
                  {new Date(item.time).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </Text>
                <Text style={styles.albumChanges} numberOfLines={3}>
                  {(item.changes || []).join(' / ')}
                </Text>
                <Text style={styles.albumPosts}>{item.postCount}この ことば</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={<Text style={styles.hint}>まだ きろくは ない。</Text>}
          />
        </View>

        <Text style={styles.footer}>ことばは えらんで あげてね。あかちゃんは ぜんぶ おぼえているから。</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  scroll: { padding: 14, paddingTop: 60, paddingBottom: 40 },
  title: { color: C.text, fontSize: 24, fontWeight: 'bold', textAlign: 'center' },
  tagline: { color: C.dim, fontSize: 12, textAlign: 'center', marginTop: 4, marginBottom: 14 },
  error: {
    color: '#ff9a9a', backgroundColor: '#3a2030', padding: 10, borderRadius: 10,
    fontSize: 12, marginBottom: 10, textAlign: 'center',
  },
  babyPanel: {
    backgroundColor: C.panel, borderRadius: 18, borderWidth: 1, borderColor: C.border,
    padding: 14, marginBottom: 14,
  },
  panel: {
    backgroundColor: C.panel, borderRadius: 18, borderWidth: 1, borderColor: C.border,
    padding: 14, marginBottom: 14,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  stageBadge: {
    backgroundColor: '#6e4b8f', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 4,
  },
  stageText: { color: C.text, fontSize: 13 },
  ageText: { color: C.dim, fontSize: 12 },
  canvasBox: { height: 340, borderRadius: 14, overflow: 'hidden', marginTop: 10 },
  mood: { color: '#ffd9e5', fontSize: 14, textAlign: 'center', marginTop: 12, lineHeight: 20 },
  changes: { marginTop: 8, alignItems: 'center', gap: 4 },
  changeItem: {
    color: C.accent2, fontSize: 12, backgroundColor: C.panelSoft,
    borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3, overflow: 'hidden',
  },
  countdownRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', marginTop: 10 },
  dimText: { color: C.dim, fontSize: 12 },
  countdown: { color: C.text, fontSize: 20, fontWeight: 'bold', letterSpacing: 2 },
  stats: { marginTop: 12, gap: 6 },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statLabel: { color: C.dim, fontSize: 11, width: 52 },
  barBg: { flex: 1, height: 9, backgroundColor: '#171221', borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  sectionTitle: { color: C.text, fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  hint: { color: C.dim, fontSize: 11, marginBottom: 10, lineHeight: 16 },
  input: {
    backgroundColor: C.panelSoft, borderWidth: 1, borderColor: C.border, borderRadius: 10,
    color: C.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginBottom: 8,
  },
  textarea: { minHeight: 70, textAlignVertical: 'top' },
  feedback: { color: C.accent2, fontSize: 12, marginBottom: 8 },
  button: {
    backgroundColor: C.accent, borderRadius: 999, paddingVertical: 12, alignItems: 'center',
  },
  backButton: {
    backgroundColor: C.panelSoft, borderWidth: 1, borderColor: C.accent, borderRadius: 999,
    paddingVertical: 10, alignItems: 'center', marginTop: 12,
  },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  postItem: { backgroundColor: C.panelSoft, borderRadius: 12, padding: 10, marginBottom: 8 },
  postHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  postName: { color: C.dim, fontSize: 11 },
  postTime: { color: C.dim, fontSize: 11 },
  postText: { color: C.text, fontSize: 13, lineHeight: 19 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 },
  tag: {
    color: '#cbb8ee', backgroundColor: '#3d2f57', fontSize: 10,
    borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden',
  },
  albumItem: {
    backgroundColor: C.panelSoft, borderRadius: 12, padding: 10, marginRight: 8,
    width: 150, borderWidth: 1, borderColor: 'transparent',
  },
  albumItemActive: { borderColor: C.accent },
  albumStage: { color: C.text, fontSize: 12, fontWeight: 'bold' },
  albumTime: { color: C.dim, fontSize: 10, marginTop: 2 },
  albumChanges: { color: C.accent2, fontSize: 10, marginTop: 6, lineHeight: 14 },
  albumPosts: { color: C.dim, fontSize: 10, marginTop: 6 },
  footer: { color: C.dim, fontSize: 10, textAlign: 'center', marginTop: 10 },
});
