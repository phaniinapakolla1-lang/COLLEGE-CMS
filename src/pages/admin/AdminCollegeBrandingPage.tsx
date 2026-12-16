import React, { useEffect, useState } from 'react';
import { Building2, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { compressImageFileToDataUrl } from '../../lib/localPrefs';
import { fetchCachedErpBranding, invalidateDbCache } from '../../lib/dbCache';
import { isDemoProfile, supabase } from '../../lib/supabase';
import { validateBrandingImageFile, validateCollegeWebsiteUrl } from '../../lib/brandingUtils';

interface BrandingFormState {
  college_name: string;
  college_subtitle: string;
  college_address: string;
  college_website: string;
  college_tagline: string;
  college_description: string;
  college_logo_data: string;
  principal_sign_data: string;
  college_stamp_data: string;
}

const DEFAULT_FORM: BrandingFormState = {
  college_name: 'College ERP',
  college_subtitle: '',
  college_address: '',
  college_website: '',
  college_tagline: '',
  college_description: '',
  college_logo_data: '',
  principal_sign_data: '',
  college_stamp_data: '',
};

export const AdminCollegeBrandingPage: React.FC = () => {
  const { profile } = useAuth();
  const demo = isDemoProfile(profile);
  const [form, setForm] = useState<BrandingFormState>(DEFAULT_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState<BrandingFormState>(DEFAULT_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let alive = true;
    fetchCachedErpBranding(true)
      .then((data) => {
        if (!alive) return;
        if (data) {
          const next: BrandingFormState = {
            college_name: data.college_name || 'College ERP',
            college_subtitle: data.college_subtitle || '',
            college_address: data.college_address || '',
            college_website: data.college_website || '',
            college_tagline: data.college_tagline || '',
            college_description: data.college_description || '',
            college_logo_data: data.college_logo_data || '',
            principal_sign_data: data.principal_sign_data || '',
            college_stamp_data: data.college_stamp_data || '',
          };
          setForm(next);
          setSavedSnapshot(next);
        }
        setLoading(false);
      })
      .catch(() => {
        if (alive) {
          setErrorMsg('Could not load current college branding. Please refresh and try again.');
          setLoading(false);
        }
      });
    return () => { alive = false; };
  }, []);

  const hasUnsavedChanges = JSON.stringify(form) !== JSON.stringify(savedSnapshot);

  const setField = (key: keyof BrandingFormState, value: string) => {
    setErrorMsg('');
    setMessage('');
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const resetUnsaved = () => {
    setForm(savedSnapshot);
    setErrorMsg('');
    setMessage('Reverted to last saved branding.');
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setMessage('');

    const trimmedName = form.college_name.trim();
    if (!trimmedName) {
      setErrorMsg('College name is required.');
      return;
    }
    const urlCheck = validateCollegeWebsiteUrl(form.college_website);
    if (!urlCheck.valid) {
      setErrorMsg(urlCheck.error || 'Invalid website URL.');
      return;
    }
    if (demo) {
      setMessage('Demo mode: changes are previewed locally and not written to the live database.');
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.rpc('admin_save_college_branding', {
        p_college_name: trimmedName,
        p_college_subtitle: form.college_subtitle.trim(),
        p_college_address: form.college_address.trim(),
        p_college_logo_data: form.college_logo_data,
        p_principal_sign_data: form.principal_sign_data,
        p_college_stamp_data: form.college_stamp_data,
        p_default_exam_instructions: null,
        p_hall_ticket_template: null,
        p_college_website: form.college_website.trim(),
        p_coe_sign_data: null,
        p_college_tagline: form.college_tagline.trim(),
        p_college_description: form.college_description.trim(),
      });
      if (error) throw error;
      const saved: BrandingFormState = {
        ...form,
        college_name: trimmedName,
        college_subtitle: form.college_subtitle.trim(),
        college_address: form.college_address.trim(),
        college_website: form.college_website.trim(),
        college_tagline: form.college_tagline.trim(),
        college_description: form.college_description.trim(),
      };
      setForm(saved);
      setSavedSnapshot(saved);
      invalidateDbCache(['erp_branding', 'public_branding']);
      window.dispatchEvent(new Event('erp-branding-updated'));
      setMessage('College identity and branding saved. Header, login page, and printable documents are updated.');
    } catch (err: any) {
      setErrorMsg(`Could not save branding: ${err?.message || 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  const imageField = (
    key: 'college_logo_data' | 'principal_sign_data' | 'college_stamp_data',
    label: string,
    helperText: string,
    maxWidth: number,
  ) => (
    <div key={key} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div>
        <strong style={{ fontSize: 13 }}>{label}</strong>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{helperText}</div>
      </div>
      <div style={{ height: 92, display: 'grid', placeItems: 'center', background: '#fff', border: '1px dashed var(--border-strong)', borderRadius: 6, overflow: 'hidden', padding: 6 }}>
        {form[key] ? (
          <img src={form[key]} alt={label} style={{ maxWidth: '95%', maxHeight: 80, objectFit: 'contain' }} />
        ) : (
          <span style={{ color: '#64748b', fontSize: 12 }}>No image uploaded</span>
        )}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <label className="btn" style={{ cursor: 'pointer', flex: 1, textAlign: 'center', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Upload size={14} /> {form[key] ? 'Replace' : 'Upload'}
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
            hidden
            onChange={async (e) => {
              const input = e.currentTarget;
              const file = input.files?.[0];
              if (!file) return;
              const check = validateBrandingImageFile(file);
              if (!check.valid) {
                setErrorMsg(check.error || 'Invalid image file.');
                input.value = '';
                return;
              }
              try {
                const compressed = await compressImageFileToDataUrl(file, maxWidth);
                setField(key, compressed);
              } catch (err: any) {
                setErrorMsg(err?.message || 'Could not process image.');
              }
              input.value = '';
            }}
          />
        </label>
        {form[key] && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => setField(key, '')}
            title={`Remove ${label.toLowerCase()}`}
          >
            <Trash2 size={14} /> Remove
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="erp-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">College Identity &amp; Branding</h1>
          <p className="page-sub">
            Admin-only settings for the college logo, name, official stamps, public login screen, and printable documents.
          </p>
        </div>
        {hasUnsavedChanges && (
          <span className="badge" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
            Unsaved changes
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="card" role="alert" style={{ borderLeft: '4px solid #dc2626', padding: '10px 14px', marginBottom: 14, maxWidth: 980 }}>
          {errorMsg}
        </div>
      )}
      {message && (
        <div className="badge badge-primary" role="status" style={{ padding: '8px 12px', whiteSpace: 'normal', marginBottom: 14 }}>
          {message}
        </div>
      )}

      <form className="card" onSubmit={save} style={{ maxWidth: 980, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Building2 size={20} />
          <div>
            <strong>Official college identity</strong>
            <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              Changes apply across the Login screen, Sidebar &amp; Header, Hall Tickets, and Official Reports. Accepted image formats: PNG, JPG, WebP (max 2 MB).
            </div>
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading current branding…</p>
        ) : (
          <>
            <div className="grid-2">
              <div>
                <label>College name *</label>
                <input required maxLength={160} value={form.college_name} onChange={(e) => setField('college_name', e.target.value)} />
              </div>
              <div>
                <label>Subtitle / affiliation</label>
                <input maxLength={200} value={form.college_subtitle} onChange={(e) => setField('college_subtitle', e.target.value)} placeholder="e.g., Affiliated to Osmania University · NAAC A+" />
              </div>
              <div>
                <label>Campus address</label>
                <input maxLength={240} value={form.college_address} onChange={(e) => setField('college_address', e.target.value)} placeholder="Street, City, State, PIN" />
              </div>
              <div>
                <label>College website</label>
                <input maxLength={200} value={form.college_website} onChange={(e) => setField('college_website', e.target.value)} placeholder="https://example.edu.in" />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              {imageField('college_logo_data', 'College Logo', 'Shown on Login, Sidebar, Header & Hall Tickets', 320)}
              {imageField('principal_sign_data', 'Principal Signature', 'Shown on official Hall Tickets & Certificates', 320)}
              {imageField('college_stamp_data', 'Official College Stamp', 'Shown on printed examination documents', 280)}
            </div>

            <div className="grid-2">
              <div>
                <label>Login page headline / tagline</label>
                <input maxLength={200} value={form.college_tagline} onChange={(e) => setField('college_tagline', e.target.value)} placeholder="Short headline on the sign-in screen" />
              </div>
              <div>
                <label>Login page college description</label>
                <textarea rows={3} maxLength={600} value={form.college_description} onChange={(e) => setField('college_description', e.target.value)} placeholder="Brief overview shown to students and staff on login" />
              </div>
            </div>

            {/* Live Letterhead & Portal Preview */}
            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14, background: 'var(--surface-alt)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 10 }}>
                Live Preview — Official Document &amp; Portal Header
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: '#fff', color: '#0f172a', padding: 14, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                {form.college_logo_data ? (
                  <img src={form.college_logo_data} alt="Logo preview" style={{ width: 58, height: 58, objectFit: 'contain' }} />
                ) : (
                  <div style={{ width: 58, height: 58, borderRadius: 8, background: '#f1f5f9', display: 'grid', placeItems: 'center', color: '#64748b', fontSize: 11 }}>
                    No Logo
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{form.college_name || 'College ERP'}</div>
                  {form.college_subtitle && <div style={{ fontSize: 12.5, color: '#475569' }}>{form.college_subtitle}</div>}
                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                    {[form.college_address, form.college_website].filter(Boolean).join(' · ') || 'Add campus address and website above'}
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
              {hasUnsavedChanges && (
                <button type="button" className="btn" onClick={resetUnsaved} disabled={saving}>
                  <RotateCcw size={15} /> Reset Changes
                </button>
              )}
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={15} /> {saving ? 'Saving…' : 'Save college branding'}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
};
