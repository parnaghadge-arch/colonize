import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { api, resolveBaseUrl, tokenStore } from '../lib/api.ts';
import { useSession } from '../lib/session.tsx';
import { colors } from './ui.tsx';
import { notifyWhileAway, requestAlerts, supportsAlerts } from '../lib/browserAlerts';

type Notice = { id: string; title: string; message: string; createdAt: string; readAt: string | null };
type Inbox = { items: Notice[]; unread: number };

/** Live inbox is authenticated per user. Polling reloads missed events after a disconnect. */
export function Notifications() {
  const { who } = useSession();
  const [inbox, setInbox] = useState<Inbox>({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [alertStatus, setAlertStatus] = useState('');
  const pulse = useRef(new Animated.Value(1)).current;
  const alive = useRef(true);
  const load = useCallback(async () => {
    try {
      const data = await api.get<Inbox>('/notifications');
      if (alive.current) { setInbox(data); setError(''); }
    } catch { if (alive.current) setError('Could not refresh notifications.'); }
  }, []);
  useEffect(() => {
    alive.current = true;
    let socket: Socket | undefined;
    void load();
    void (async () => {
      const token = await tokenStore.token();
      if (!token || !alive.current) return;
      const base = resolveBaseUrl();
      const origin = base.startsWith('/') && Platform.OS === 'web' ? window.location.origin : base.replace(/\/api\/?$/, '');
      socket = io(origin, { path: '/realtime', auth: { token }, transports: ['websocket', 'polling'] });
      socket.on('connect', () => { setConnected(true); void load(); });
      socket.on('disconnect', () => setConnected(false));
      socket.on('connect_error', () => setConnected(false));
      socket.on('notification:new', () => {
        void load();
        notifyWhileAway();
        void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
          if (!reduce && alive.current) Animated.sequence([
            Animated.timing(pulse, { toValue: 1.16, duration: 170, useNativeDriver: true }),
            Animated.spring(pulse, { toValue: 1, useNativeDriver: true }),
          ]).start();
        });
      });
    })();
    const timer = setInterval(() => void load(), 30000);
    return () => { alive.current = false; clearInterval(timer); socket?.disconnect(); };
  }, [who?.user?.id, who?.society?.id, load, pulse]);
  async function markRead() {
    try { await api.post('/notifications/read-all', {}); await load(); }
    catch { setError('Could not mark notifications as read.'); }
  }
  return <View style={{ flex: 1, alignItems: 'flex-end' }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Notifications, ${inbox.unread} unread`} onPress={() => setOpen(!open)} style={styles.trigger}>
      <Animated.View style={{ transform: [{ scale: pulse }], flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>♧  Alerts</Text>
        {inbox.unread > 0 ? <Text style={styles.badge}>{inbox.unread > 99 ? '99+' : inbox.unread}</Text> : null}
      </Animated.View>
    </Pressable>
    {open ? <View style={styles.panel}>
      <View style={styles.row}><Text style={styles.title}>Notifications</Text><Pressable accessibilityRole="button" onPress={() => setOpen(false)}><Text style={styles.link}>Close</Text></Pressable></View>
      <Text style={styles.muted}>{connected ? '● Live updates connected' : '○ Reconnecting · refreshing periodically'}</Text>
      {error ? <Text style={{ color: colors.danger, marginTop: 6 }}>{error}</Text> : null}
      <View style={[styles.row, { marginTop: 10 }]}>
        <Pressable accessibilityRole="button" onPress={() => void markRead()}><Text style={styles.link}>Mark all read</Text></Pressable>
        {supportsAlerts() ? <Pressable accessibilityRole="button" onPress={() => void requestAlerts().then(setAlertStatus)}><Text style={styles.link}>Enable browser alerts</Text></Pressable> : null}
      </View>
      {alertStatus ? <Text style={styles.muted}>{alertStatus}</Text> : null}
      <ScrollView style={{ maxHeight: 260, marginTop: 8 }} nestedScrollEnabled>
        {inbox.items.length === 0 ? <Text style={[styles.muted, { paddingVertical: 18 }]}>You’re all caught up.</Text> : inbox.items.map((item) => <View key={item.id} style={styles.item}>
          <Text style={{ color: colors.text, fontWeight: item.readAt ? '500' : '800' }}>{item.readAt ? '' : '●  '}{item.title || 'Notification'}</Text>
          <Text style={[styles.muted, { marginTop: 4 }]}>{item.message}</Text>
          <Text style={[styles.muted, { marginTop: 4, fontSize: 11 }]}>{item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}</Text>
        </View>)}
      </ScrollView>
    </View> : null}
  </View>;
}
const styles = StyleSheet.create({
  trigger: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 14, backgroundColor: colors.brandSoft },
  badge: { overflow: 'hidden', color: '#fff', backgroundColor: colors.danger, borderRadius: 20, paddingHorizontal: 6, paddingVertical: 2, fontSize: 11, fontWeight: '800' },
  panel: { width: '100%', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 18, padding: 16, marginHorizontal: 8, marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  link: { color: colors.brand, fontSize: 13, fontWeight: '700', paddingVertical: 6 },
  muted: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  item: { borderTopWidth: 1, borderColor: colors.border, paddingVertical: 11 },
});
