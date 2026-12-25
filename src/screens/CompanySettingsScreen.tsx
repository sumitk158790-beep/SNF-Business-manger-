import React, { useRef, useState } from 'react';
import {
  Building2,
  Loader2,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CompanySettings } from '../types/snf';
import {
  InvoiceLogoMark,
  MobileAppBar,
  SectionTitle,
} from '../components/common/PhoneUI';

const MAX_LOGO_DATA_URL_LENGTH = 340000;

async function compressImageToDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP image file.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
    el.src = rawDataUrl;
  });

  const maxDim = 360;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not available in this browser.');
  }
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  // Keep PNG if source is PNG and compact enough (preserves transparency); otherwise compress to JPEG.
  if (file.type.toLowerCase() === 'image/png') {
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= MAX_LOGO_DATA_URL_LENGTH) return pngUrl;
  }

  for (const quality of [0.88, 0.78, 0.65, 0.5]) {
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    const jpgUrl = canvas.toDataURL('image/jpeg', quality);
    if (jpgUrl.length <= MAX_LOGO_DATA_URL_LENGTH) return jpgUrl;
  }

  throw new Error('Logo image is still too large after compression. Please pick a simpler image.');
}

export function CompanySettingsScreen({
  settings,
  onSave,
  onBack,
  onShowToast,
}: {
  settings: CompanySettings;
  onSave: (next: CompanySettings) => Promise<void>;
  onBack: () => void;
  onShowToast: (msg: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [companyName, setCompanyName] = useState(settings.companyName || 'SUGA NATIONAL FISH');
  const [brandName, setBrandName] = useState(settings.brandName || 'SNF');
  const [phone, setPhone] = useState(settings.phone || '');
  const [address, setAddress] = useState(settings.address || '');
  const [email, setEmail] = useState(settings.email || '');
  const [gstNumber, setGstNumber] = useState(settings.gstNumber || '');
  const [footerNote, setFooterNote] = useState(settings.footerNote || '');
  const [logoDataUrl, setLogoDataUrl] = useState(settings.logoDataUrl || '');
  const [processingLogo, setProcessingLogo] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingLogo(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setLogoDataUrl(compressed);
      onShowToast('Logo ready. Tap Save Company Settings to apply to all invoices.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not process logo.');
    } finally {
      setProcessingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (companyName.trim().length < 2 || brandName.trim().length < 1) {
      onShowToast('Company Name and Brand Name are required.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        companyName: companyName.trim(),
        brandName: brandName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        email: email.trim(),
        gstNumber: gstNumber.trim(),
        footerNote: footerNote.trim(),
        logoDataUrl,
      });
      onShowToast('Company Settings saved. All bills, PDFs, and prints updated.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not save company settings.');
    } finally {
      setSaving(false);
    }
  };

  const logoSizeKb = logoDataUrl ? Math.round((logoDataUrl.length * 3) / 4 / 1024) : 0;

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <MobileAppBar
        title="Company Settings"
        subtitle="Admin only · Shared across all invoices"
        tone="navy"
        onBack={onBack}
      />

      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-4">
        {/* Live Invoice Header Preview */}
        <div className="space-y-1.5">
          <SectionTitle title="Live Invoice Header Preview" />
          <div className="rounded-2xl overflow-hidden shadow-sm border border-[#D8B45B]/35">
            <div className="bg-[#0B1B36] text-white p-4">
              <div className="flex items-start gap-3">
                <InvoiceLogoMark
                  logoDataUrl={logoDataUrl}
                  companyName={companyName || 'SUGA NATIONAL FISH'}
                  size={50}
                  tone="dark"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[9px] font-semibold tracking-[0.16em] text-[#EAD08B] uppercase">
                    Tax / Wholesale Invoice · {brandName || 'SNF'}
                  </p>
                  <p className="text-[14px] font-bold tracking-tight leading-snug mt-0.5 break-words">
                    {companyName || 'SUGA NATIONAL FISH'}
                  </p>
                  {address ? (
                    <p className="text-[10px] text-slate-300 mt-1 line-clamp-2">{address}</p>
                  ) : null}
                  <p className="text-[10px] text-slate-300 mt-0.5 font-mono">
                    {[phone, email].filter(Boolean).join(' · ') || 'Add phone number below'}
                  </p>
                </div>
              </div>
            </div>
            <div className="h-1 bg-[#154090]" />
            <div className="h-[2px] bg-[#D8B45B]" />
          </div>
        </div>

        {/* Logo Upload Control */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-bold text-[#0B1B36]">Official Company Logo</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {logoDataUrl
                  ? `Uploaded (${logoSizeKb} KB) · Shown on bills, PDFs & print`
                  : 'No logo uploaded — invoices show a temporary placeholder'}
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={processingLogo}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 h-10 px-3 rounded-xl bg-[#EEF3FB] text-[#154090] text-[12px] font-semibold flex items-center justify-center gap-1.5 hover:bg-[#E2ECFA] disabled:opacity-60"
            >
              {processingLogo ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>{logoDataUrl ? 'Change Logo' : 'Upload Logo (PNG/JPG)'}</span>
            </button>
            {logoDataUrl ? (
              <button
                type="button"
                onClick={() => {
                  setLogoDataUrl('');
                  onShowToast('Logo cleared. Save to revert invoices to placeholder.');
                }}
                aria-label="Remove logo"
                className="h-10 px-3 rounded-xl border border-rose-200 text-rose-700 text-[12px] font-semibold flex items-center gap-1 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            ) : null}
          </div>
          <p className="text-[10.5px] text-slate-400">
            Square or horizontal PNG/JPG/WebP logo recommended. Automatically resized and compressed for Cloud Firestore.
          </p>
        </div>

        {/* Company Details Form */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3.5">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#154090]" />
            <SectionTitle title="Company Details" />
          </div>

          <div>
            <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
              Company Name *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="SUGA NATIONAL FISH"
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-[13px] font-semibold text-[#0B1B36] outline-none focus:border-[#154090]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                Brand Name *
              </label>
              <input
                type="text"
                required
                minLength={1}
                maxLength={30}
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="SNF"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-[13px] font-bold text-[#0B1B36] outline-none focus:border-[#154090]"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98420 55108"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono text-[12.5px] outline-none focus:border-[#154090]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
              Business Address
            </label>
            <textarea
              rows={2}
              maxLength={220}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Wholesale Fish Market, Stall 14 & 15, Harbour Road"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[12.5px] outline-none focus:border-[#154090] resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                Email (Optional)
              </label>
              <input
                type="email"
                maxLength={100}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="billing@snf.in"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-[12px] outline-none focus:border-[#154090]"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                GST / Reg No.
              </label>
              <input
                type="text"
                maxLength={40}
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value)}
                placeholder="Optional"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono text-[12px] outline-none focus:border-[#154090]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
              Invoice Footer Note
            </label>
            <input
              type="text"
              maxLength={200}
              value={footerNote}
              onChange={(e) => setFooterNote(e.target.value)}
              placeholder="Thank you for your business."
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-[12.5px] outline-none focus:border-[#154090]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || processingLogo}
          className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{saving ? 'Saving Settings...' : 'Save Company Settings'}</span>
        </button>

        {settings.updatedAt ? (
          <p className="text-center text-[10.5px] text-slate-400 pb-2">
            Last updated: {settings.updatedAt}
          </p>
        ) : null}
      </form>
    </div>
  );
}
