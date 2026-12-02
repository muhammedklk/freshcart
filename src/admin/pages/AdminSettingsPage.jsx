import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdmin } from '../AdminContext';
import { ErrorPanel, TableSkeleton } from '../components/AdminUI';
import ImageUploader from '../components/ImageUploader';

export default function AdminSettingsPage() {
  const { notify } = useAdmin();
  const [settings, setSettings] = useState(null);
  const [citiesText, setCitiesText] = useState('');
  const [pinsText, setPinsText] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminService.getSettings();
      setSettings(data);
      setCitiesText((data.serviceableCities || []).join(', '));
      setPinsText((data.serviceablePinPrefixes || []).join(', '));
    } catch (err) {
      setError(err?.message || 'Unable to load store settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const payload = {
        storeName: settings.storeName,
        storeLogo: settings.storeLogo || '',
        supportEmail: settings.supportEmail,
        supportPhone: settings.supportPhone,
        currency: settings.currency,
        storeAvailable: Boolean(settings.storeAvailable),
        maintenanceMode: Boolean(settings.maintenanceMode),
        deliveryFee: Number(settings.deliveryFee),
        freeDeliveryThreshold: Number(settings.freeDeliveryThreshold),
        expressEtaMinutes: Number(settings.expressEtaMinutes),
        minimumOrderAmount: Number(settings.minimumOrderAmount),
        autoDiscountThreshold: Number(settings.autoDiscountThreshold),
        autoDiscountAmount: Number(settings.autoDiscountAmount),
        taxRate: Number(settings.taxRate),
        taxIncludedInPrice: Boolean(settings.taxIncludedInPrice),
        returnWindowHours: Number(settings.returnWindowHours),
        lowStockThreshold: Number(settings.lowStockThreshold),
        serviceableCities: citiesText.split(',').map((s) => s.trim()).filter(Boolean),
        serviceablePinPrefixes: pinsText.split(',').map((s) => s.trim()).filter(Boolean),
        deliverySlots: settings.deliverySlots || [],
      };
      const updated = await adminService.updateSettings(payload);
      setSettings(updated);
      notify('Store settings saved cleanly');
    } catch (err) {
      notify(err?.message || 'Could not update store settings.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleCleanupMedia = async () => {
    try {
      const res = await adminService.cleanupOrphanedMedia();
      notify(`Orphaned media check complete: ${res?.removedCount ?? 0} removed`);
    } catch (err) {
      notify(err?.message || 'Media cleanup failed.', 'danger');
    }
  };

  const addSlot = () => {
    setSettings((s) => ({
      ...s,
      deliverySlots: [
        ...(s.deliverySlots || []),
        { id: `slot-${Date.now().toString(36)}`, label: 'New Slot', window: '10:00 AM - 1:00 PM', active: true },
      ],
    }));
  };

  if (loading) return <TableSkeleton rows={6} />;
  if (error) return <ErrorPanel message={error} onRetry={loadSettings} />;
  if (!settings) return null;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Store Settings & Operations</h1>
          <p>Control branding, checkout charges, tax rates, availability, serviceable zones, and time slots.</p>
        </div>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={handleCleanupMedia}>
          <Sparkles size={15} /> Cleanup Orphaned Media
        </button>
      </div>

      <form onSubmit={handleSave} style={{ display: 'grid', gap: 18 }}>
        <div className="adm-card" style={{ display: 'grid', gap: 14 }}>
          <h3 style={{ fontSize: 15 }}>Store Identity & Availability</h3>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Store Name</span>
              <input className="adm-input" required value={settings.storeName || ''} onChange={(e) => setSettings((s) => ({ ...s, storeName: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Currency Code</span>
              <input className="adm-input" value={settings.currency || 'INR'} onChange={(e) => setSettings((s) => ({ ...s, currency: e.target.value.toUpperCase() }))} />
            </label>
            <label className="adm-field">
              <span>Support Email</span>
              <input type="email" className="adm-input" required value={settings.supportEmail || ''} onChange={(e) => setSettings((s) => ({ ...s, supportEmail: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Support Phone</span>
              <input className="adm-input" value={settings.supportPhone || ''} onChange={(e) => setSettings((s) => ({ ...s, supportPhone: e.target.value }))} />
            </label>
            <ImageUploader type="brand" label="Store Logo" value={settings.storeLogo || ''} onChange={(storeLogo) => setSettings((s) => ({ ...s, storeLogo }))} onNotify={notify} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
            <label className="adm-check">
              <input type="checkbox" checked={Boolean(settings.storeAvailable)} onChange={(e) => setSettings((s) => ({ ...s, storeAvailable: e.target.checked }))} />
              Store Accepting Customer Orders
            </label>
            <label className="adm-check">
              <input type="checkbox" checked={Boolean(settings.maintenanceMode)} onChange={(e) => setSettings((s) => ({ ...s, maintenanceMode: e.target.checked }))} />
              Enable Maintenance Mode (Blocks Checkout)
            </label>
          </div>
        </div>

        <div className="adm-card" style={{ display: 'grid', gap: 14 }}>
          <h3 style={{ fontSize: 15 }}>Pricing, Delivery & Thresholds</h3>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Standard Delivery Fee</span>
              <input type="number" min="0" className="adm-input" value={settings.deliveryFee ?? 0} onChange={(e) => setSettings((s) => ({ ...s, deliveryFee: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Free Delivery Threshold</span>
              <input type="number" min="0" className="adm-input" value={settings.freeDeliveryThreshold ?? 0} onChange={(e) => setSettings((s) => ({ ...s, freeDeliveryThreshold: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Minimum Order Amount</span>
              <input type="number" min="0" className="adm-input" value={settings.minimumOrderAmount ?? 0} onChange={(e) => setSettings((s) => ({ ...s, minimumOrderAmount: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Express ETA (Minutes)</span>
              <input type="number" min="5" className="adm-input" value={settings.expressEtaMinutes ?? 45} onChange={(e) => setSettings((s) => ({ ...s, expressEtaMinutes: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Auto-Offer Threshold</span>
              <input type="number" min="0" className="adm-input" value={settings.autoDiscountThreshold ?? 0} onChange={(e) => setSettings((s) => ({ ...s, autoDiscountThreshold: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Auto-Offer Discount Amount</span>
              <input type="number" min="0" className="adm-input" value={settings.autoDiscountAmount ?? 0} onChange={(e) => setSettings((s) => ({ ...s, autoDiscountAmount: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Tax Rate (%)</span>
              <input type="number" min="0" max="50" step="0.1" className="adm-input" value={settings.taxRate ?? 0} onChange={(e) => setSettings((s) => ({ ...s, taxRate: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Low-Stock Alert Threshold</span>
              <input type="number" min="1" className="adm-input" value={settings.lowStockThreshold ?? 8} onChange={(e) => setSettings((s) => ({ ...s, lowStockThreshold: e.target.value }))} />
            </label>
            <label className="adm-field">
              <span>Return Window (Hours)</span>
              <input type="number" min="1" className="adm-input" value={settings.returnWindowHours ?? 24} onChange={(e) => setSettings((s) => ({ ...s, returnWindowHours: e.target.value }))} />
            </label>
          </div>
          <label className="adm-check">
            <input type="checkbox" checked={Boolean(settings.taxIncludedInPrice)} onChange={(e) => setSettings((s) => ({ ...s, taxIncludedInPrice: e.target.checked }))} />
            Catalog prices already include tax
          </label>
        </div>

        <div className="adm-card" style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 15 }}>Delivery Zones & Slots</h3>
            <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={addSlot}>
              <Plus size={14} /> Add Slot
            </button>
          </div>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Serviceable Cities (comma-separated)</span>
              <input className="adm-input" value={citiesText} onChange={(e) => setCitiesText(e.target.value)} />
            </label>
            <label className="adm-field">
              <span>Pin Prefixes (comma-separated)</span>
              <input className="adm-input" value={pinsText} onChange={(e) => setPinsText(e.target.value)} />
            </label>
          </div>
          {(settings.deliverySlots || []).map((slot, idx) => (
            <div key={slot.id || idx} className="adm-slot-row">
              <input
                className="adm-input"
                value={slot.label}
                onChange={(e) => setSettings((s) => {
                  const next = [...s.deliverySlots];
                  next[idx] = { ...slot, label: e.target.value };
                  return { ...s, deliverySlots: next };
                })}
              />
              <input
                className="adm-input"
                value={slot.window}
                onChange={(e) => setSettings((s) => {
                  const next = [...s.deliverySlots];
                  next[idx] = { ...slot, window: e.target.value };
                  return { ...s, deliverySlots: next };
                })}
              />
              <label className="adm-check">
                <input
                  type="checkbox"
                  checked={Boolean(slot.active)}
                  onChange={(e) => setSettings((s) => {
                    const next = [...s.deliverySlots];
                    next[idx] = { ...slot, active: e.target.checked };
                    return { ...s, deliverySlots: next };
                  })}
                />
                Active
              </label>
              <button
                type="button"
                className="adm-icon-btn adm-icon-btn--danger"
                aria-label="Remove delivery slot"
                onClick={() => setSettings((s) => ({ ...s, deliverySlots: s.deliverySlots.filter((_, i) => i !== idx) }))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
            <Save size={15} /> {saving ? 'Saving Settings…' : 'Save Store Settings'}
          </button>
        </div>
      </form>
    </>
  );
}
