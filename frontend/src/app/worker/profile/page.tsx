'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { Upload, MapPin, Phone, UserCircle } from 'lucide-react';

export default function WorkerProfilePage() {
  const { user } = useAuth();
  const [avatar, setAvatar] = useState<string>(user?.avatar || '');
  const [uploading, setUploading] = useState(false);
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.city || '');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [catalogue, setCatalogue] = useState<{ _id: string; name: string; category: string }[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [skillSearch, setSkillSearch] = useState('');
  const [experienceYears, setExperienceYears] = useState('0');
  const [experienceSummary, setExperienceSummary] = useState('');
  const [dailyWage, setDailyWage] = useState('0');
  const [travelRange, setTravelRange] = useState('10');
  const [address, setAddress] = useState({ line1: '', line2: '', landmark: '', city: '', district: '', state: '', pincode: '' });
  const [bank, setBank] = useState({ accountName: '', accountNumber: '', ifsc: '', upiId: '' });
  const [documentType, setDocumentType] = useState('aadhaar');
  const [documentUploading, setDocumentUploading] = useState(false);
  useEffect(() => {
    Promise.allSettled([api.get('/skills', { params: { kind: 'worker' } }), api.get('/workers/me')]).then(([skillsResult, profileResult]) => {
      if (skillsResult.status === 'fulfilled') setCatalogue(skillsResult.value.data.skills || []);
      else toast.error('Could not load the master service catalogue.');
      if (profileResult.status === 'fulfilled') { const worker = profileResult.value.data.worker; setSelectedSkills((worker?.skills || []).map((skill: { _id: string }) => skill._id)); setBio(worker?.bio || ''); setExperienceYears(String(worker?.experienceYears || 0)); setExperienceSummary(worker?.experienceSummary || ''); setDailyWage(String(worker?.expectedDailyWage || 0)); setTravelRange(String(worker?.workingRadiusKm || 10)); setAddress({ line1: worker?.address?.line1 || '', line2: worker?.address?.line2 || '', landmark: worker?.address?.landmark || '', city: worker?.address?.city || '', district: worker?.address?.district || '', state: worker?.address?.state || '', pincode: worker?.address?.pincode || '' }); setBank({ accountName: worker?.bankDetails?.accountName || '', accountNumber: '', ifsc: worker?.bankDetails?.ifsc || '', upiId: worker?.bankDetails?.upiId || '' }); }
    });
  }, []);
  const filteredSkills = useMemo(() => catalogue.filter((skill) => skill.name.toLowerCase().includes(skillSearch.trim().toLowerCase())), [catalogue, skillSearch]);

  const handleAvatarUpload = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image too large. Max 2MB.');
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const res = await api.post('/users/avatar', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setAvatar(res.data.avatar);
      toast.success('Profile photo updated');
    } catch {
      toast.error('Upload failed');
    } finally {
      setUploading(false);
    }
  };


  const uploadDocument = async (file: File) => { if (file.size > 5 * 1024 * 1024) { toast.error('Document must be 5MB or smaller.'); return; } setDocumentUploading(true); const form = new FormData(); form.append('document', file); form.append('type', documentType); try { await api.post('/workers/documents', form, { headers: { 'Content-Type': 'multipart/form-data' } }); toast.success('Document uploaded. Admin verification is pending.'); } catch (err: unknown) { const error = err as { response?: { data?: { message?: string } } }; toast.error(error.response?.data?.message || 'Document upload failed.'); } finally { setDocumentUploading(false); } };
  const saveProfile = async () => {
    setSaving(true);
    try {
      await Promise.all([
        api.patch('/users/me', { phone, city }),
        api.patch('/workers/me', { bio, skills: selectedSkills, experienceYears: Number(experienceYears), experienceSummary, expectedDailyWage: Number(dailyWage), workingRadiusKm: Number(travelRange), address, bankDetails: bank }),
      ]);
      toast.success('Profile saved');
    } catch {
      toast.error('Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h2 className="text-xl font-bold text-brand-navy">My Profile</h2>

      <Card className="p-6">
        <div className="flex items-center gap-6">
          <div className="relative">
            {avatar ? (
              <img src={avatar} alt="Profile" className="h-24 w-24 rounded-full object-cover border-2 border-brand-orange" />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-brand-orange/10 text-brand-orange text-3xl font-bold">
                {(user?.name || 'W').charAt(0).toUpperCase()}
              </div>
            )}
            <label className="absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-brand-orange text-white shadow hover:bg-brand-orange/90">
              <Upload className="h-4 w-4" />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleAvatarUpload(e.target.files[0])}
              />
            </label>
          </div>
          <div>
            <h3 className="text-lg font-semibold">{user?.name || 'Worker'}</h3>
            <p className="text-sm text-slate-500">{user?.email || 'No email'}</p>
            {uploading && <p className="mt-1 text-xs text-brand-orange">Uploading...</p>}
          </div>
        </div>
      </Card>

      <Card className="p-6 space-y-4">
        <h3 className="font-semibold text-brand-navy">Personal Details</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium flex items-center gap-2"><Phone className="h-4 w-4 text-brand-orange" /> Phone</label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium flex items-center gap-2"><MapPin className="h-4 w-4 text-brand-orange" /> City</label>
            <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Your city" />
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium flex items-center gap-2"><UserCircle className="h-4 w-4 text-brand-orange" /> Bio</label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell us about yourself..."
            rows={3}
            className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm focus:border-brand-orange focus:outline-none focus:ring-1 focus:ring-brand-orange"
          />
        </div>
        <Button onClick={saveProfile} disabled={saving} className="bg-brand-orange hover:bg-brand-orange/90">
          {saving ? 'Saving...' : 'Save Profile'}
        </Button>
      </Card>

      <Card className="space-y-4 p-6">
        <div><h3 className="font-semibold text-brand-navy">My Service Skills</h3><p className="mt-1 text-sm text-slate-500">Select from the active 68-skill worker catalogue across 7 work categories.</p></div>
        <Input value={skillSearch} onChange={(e) => setSkillSearch(e.target.value)} placeholder="Search service skills" />
        <p className="text-xs text-slate-500">Selected: {selectedSkills.length} · Available: {catalogue.length}</p>
        <div className="flex max-h-64 flex-wrap gap-2 overflow-y-auto">
          {filteredSkills.map((skill) => {
            const active = selectedSkills.includes(skill._id);
            return <button key={skill._id} type="button" onClick={() => setSelectedSkills((old) => active ? old.filter((id) => id !== skill._id) : [...old, skill._id])} className={`rounded-full border px-3 py-1.5 text-sm ${active ? 'border-brand-orange bg-orange-50 text-brand-orange' : 'border-slate-200 text-slate-700'}`}>{skill.name}</button>;
          })}
        </div>
      </Card>


      <Card className="space-y-4 p-6"><h3 className="font-semibold text-brand-navy">Work experience & travel preferences</h3><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Experience (years)<Input type="number" min="0" max="60" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} /></label><label className="text-sm">Daily wage (₹)<Input type="number" min="0" value={dailyWage} onChange={(e) => setDailyWage(e.target.value)} /></label><label className="text-sm">Travel range (km)<Input type="number" min="1" max="100" value={travelRange} onChange={(e) => setTravelRange(e.target.value)} /></label></div><textarea value={experienceSummary} onChange={(e) => setExperienceSummary(e.target.value)} rows={3} placeholder="Describe your previous work and experience..." className="w-full rounded-xl border border-slate-200 p-3 text-sm" /></Card>
      <Card className="space-y-4 p-6"><h3 className="font-semibold text-brand-navy">Residential address</h3><Input value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} placeholder="House / street / village" /><Input value={address.line2} onChange={(e) => setAddress({ ...address, line2: e.target.value })} placeholder="Area / additional address" /><div className="grid gap-3 sm:grid-cols-2"><Input value={address.landmark} onChange={(e) => setAddress({ ...address, landmark: e.target.value })} placeholder="Landmark" /><Input value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} placeholder="City / town" /><Input value={address.district} onChange={(e) => setAddress({ ...address, district: e.target.value })} placeholder="District" /><Input value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })} placeholder="State" /><Input value={address.pincode} onChange={(e) => setAddress({ ...address, pincode: e.target.value })} placeholder="6-digit PIN code" /></div></Card>
      <Card className="space-y-4 p-6"><h3 className="font-semibold text-brand-navy">KYC & work documents</h3><p className="text-xs text-slate-500">Upload PDF/JPG/PNG/WEBP up to 5MB. Only provide documents needed for verification. Admin review is required.</p><select value={documentType} onChange={(e) => setDocumentType(e.target.value)} className="w-full rounded-xl border border-slate-200 p-3 text-sm"><option value="aadhaar">Aadhaar (identity)</option><option value="pan">PAN</option><option value="address-proof">Address proof</option><option value="skill-certificate">Skill certificate</option><option value="other">Other</option></select><label className="block cursor-pointer rounded-xl border border-dashed border-brand-orange p-4 text-center text-sm font-semibold text-brand-orange">{documentUploading ? 'Uploading...' : 'Choose & upload document'}<input type="file" accept=".pdf,image/jpeg,image/png,image/webp" className="hidden" disabled={documentUploading} onChange={(e) => e.target.files?.[0] && uploadDocument(e.target.files[0])} /></label></Card>
      <Card className="space-y-4 p-6"><h3 className="font-semibold text-brand-navy">Bank details for worker payouts</h3><p className="text-xs text-slate-500">Account number is masked after saving. Admin/bank verification is required before payout.</p><Input value={bank.accountName} onChange={(e) => setBank({ ...bank, accountName: e.target.value })} placeholder="Account holder name" /><Input value={bank.accountNumber} onChange={(e) => setBank({ ...bank, accountNumber: e.target.value })} placeholder="Bank account number (leave blank to keep saved)" /><div className="grid gap-3 sm:grid-cols-2"><Input value={bank.ifsc} onChange={(e) => setBank({ ...bank, ifsc: e.target.value.toUpperCase() })} placeholder="IFSC code" /><Input value={bank.upiId} onChange={(e) => setBank({ ...bank, upiId: e.target.value })} placeholder="UPI ID (optional)" /></div></Card>

      <Card className="p-6">
        <h3 className="font-semibold text-brand-navy">Documents</h3>
        <p className="text-sm text-slate-500 mt-1">Upload your ID and skill certificates here.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center hover:bg-slate-50 transition cursor-pointer">
            <Upload className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-medium">Aadhaar Card</p>
            <p className="text-xs text-slate-500">PDF or JPG, max 5MB</p>
          </div>
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center hover:bg-slate-50 transition cursor-pointer">
            <Upload className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-medium">Skill Certificate</p>
            <p className="text-xs text-slate-500">PDF or JPG, max 5MB</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
