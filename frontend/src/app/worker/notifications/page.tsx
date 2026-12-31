'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import api from '@/lib/api';
import { Bell, CheckCircle } from 'lucide-react';

type NotificationItem = {
  _id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  type?: string;
};

export default function WorkerNotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications((res.data.data || []) as NotificationItem[]);
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, []);

  const markRead = async (id: string) => {
    try {
      await api.patch('/notifications/read', { ids: [id] });
      setNotifications((prev) => prev.map((n) => n._id === id ? { ...n, isRead: true } : n));
    } catch { /* keep current state when request fails */ }
  };

  const markAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n._id);
    if (!unreadIds.length) return;
    setSaving(true);
    try {
      await api.patch('/notifications/read', { ids: unreadIds });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-slate-500">Loading notifications...</p>;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-navy">Notifications</h2>
          <p className="text-sm text-slate-500">{unreadCount} unread</p>
        </div>
        <Button variant="outline" size="sm" onClick={markAllRead} disabled={!unreadCount || saving}>
          <CheckCircle className="mr-1 h-4 w-4" /> {saving ? 'Saving...' : 'Mark all read'}
        </Button>
      </div>

      <div className="space-y-3">
        {notifications.map((n) => (
          <Card key={n._id} className={`p-4 transition hover:shadow-sm ${n.isRead ? 'opacity-70' : 'border-l-4 border-l-brand-orange'}`}>
            <button type="button" className="flex w-full items-start gap-3 text-left" onClick={() => !n.isRead && void markRead(n._id)}>
              <Bell className={`mt-0.5 h-5 w-5 ${n.isRead ? 'text-slate-400' : 'text-brand-orange'}`} />
              <span className="flex-1">
                <span className="block text-sm font-medium">{n.title}</span>
                <span className="block text-sm text-slate-600">{n.message}</span>
                <span className="mt-1 block text-xs text-slate-400">{new Date(n.createdAt).toLocaleString()}</span>
              </span>
              {!n.isRead && <span className="mt-1 h-2 w-2 rounded-full bg-brand-orange" />}
            </button>
          </Card>
        ))}
        {notifications.length === 0 && (
          <Card className="p-8 text-center">
            <Bell className="mx-auto h-12 w-12 text-slate-300" />
            <p className="mt-3 text-slate-500">No notifications.</p>
          </Card>
        )}
      </div>
    </div>
  );
}
