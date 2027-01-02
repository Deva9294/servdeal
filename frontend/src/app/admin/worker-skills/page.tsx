'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Search, Upload, Image as ImageIcon } from 'lucide-react';
import api from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';

type WorkerSkill = { _id: string; name: string; category?: string; image?: string };

export default function AdminWorkerSkillsPage() {
  const client = useQueryClient();
  const [query, setQuery] = useState('');
  const { data: skills = [], isLoading } = useQuery<WorkerSkill[]>({
    queryKey: ['admin-worker-skill-catalogue'],
    queryFn: async () => (await api.get('/skills/admin/worker-catalogue')).data.skills || [],
  });
  const upload = useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      const form = new FormData(); form.append('image', file);
      return (await api.post(`/skills/${id}/image`, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data.skill as WorkerSkill;
    },
    onSuccess: (updated) => {
      client.setQueryData<WorkerSkill[]>(['admin-worker-skill-catalogue'], (old = []) => old.map((s) => s._id === updated._id ? updated : s));
      client.invalidateQueries({ queryKey: ['worker-skill-catalogue'] });
      toast.success('Worker skill image saved and published across the skill catalogue.');
    },
    onError: (error: unknown) => { const e = error as { response?: { data?: { message?: string } } }; toast.error(e.response?.data?.message || 'Image upload failed. Check Cloudinary storage settings.'); },
  });
  const visible = useMemo(() => skills.filter((s) => (s.name + ' ' + (s.category || '')).toLowerCase().includes(query.trim().toLowerCase())), [skills, query]);
  const chooseImage = (skill: WorkerSkill, file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { toast.error('Only JPG, PNG or WEBP images are allowed.'); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error('Image must be 5 MB or smaller.'); return; }
    upload.mutate({ id: skill._id, file });
  };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-brand-navy">Worker Skill Image Catalogue</h1>
        <p className="mt-1 text-sm text-slate-600">Upload the official image for every worker skill. Admin images replace fallback photos everywhere the skill catalogue is displayed.</p>
        <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-900"><strong>Recommended image:</strong> 1200 × 800 px (3:2), JPG / PNG / WEBP, maximum 5 MB. Images are optimized automatically. Worker-set daily/monthly rates remain separate and are shown to customers in nearby results and booking.</div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Card className="p-4"><p className="text-xs text-slate-500">Worker skills</p><p className="text-2xl font-bold">{skills.length}</p></Card><Card className="p-4"><p className="text-xs text-slate-500">Images uploaded</p><p className="text-2xl font-bold">{skills.filter((s) => !!s.image).length}</p></Card><Card className="p-4"><p className="text-xs text-slate-500">Need image</p><p className="text-2xl font-bold">{skills.filter((s) => !s.image).length}</p></Card></div>
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search worker skill or category" className="pl-10" /></div>
      {isLoading ? <p className="text-sm text-slate-500">Loading worker skills…</p> : <Card className="overflow-hidden"><div className="flex items-center justify-between border-b p-4"><h2 className="font-semibold">All worker skills</h2><span className="text-sm text-slate-500">{visible.length} shown</span></div><div className="divide-y">{visible.map((skill) => <div key={skill._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"><div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-slate-100">{skill.image ? <img src={skill.image} alt={skill.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-400"><ImageIcon className="h-7 w-7" /></div>}</div><div className="min-w-0 flex-1"><p className="font-semibold text-brand-navy">{skill.name}</p><p className="text-xs text-slate-500">{skill.category || 'General'} · {skill.image ? 'Admin image saved' : 'Using fallback photo'}</p></div><label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-brand-navy hover:border-orange-300 hover:text-orange-700"><Upload className="h-4 w-4" />{skill.image ? 'Replace image' : 'Upload image'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { chooseImage(skill, e.target.files?.[0]); e.currentTarget.value = ''; }} /></label></div>)}{!visible.length && <p className="p-6 text-sm text-slate-500">No matching worker skills.</p>}</div></Card>}
      {upload.isPending && <p className="text-xs text-slate-500">Uploading and optimizing image…</p>}
    </div>
  );
}
