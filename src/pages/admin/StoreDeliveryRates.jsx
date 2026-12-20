
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  MapPin,
  Package,
  RefreshCw,
  Save,
  Search,
  Truck,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import './StoreDeliveryRates.css';

const formatNaira = (value) =>
  `₦${Number(value || 0).toLocaleString('en-NG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;

export default function StoreDeliveryRates() {
  const [locations, setLocations] = useState([]);
  const [zones, setZones] = useState([]);
  const [rates, setRates] = useState([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [drafts, setDrafts] = useState({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [togglingId, setTogglingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    setNotice('');

    try {
      const [locationResult, zoneResult, rateResult] = await Promise.all([
        supabase
          .from('store_dispatch_locations')
          .select('id, location_name, state, city, active')
          .eq('active', true)
          .order('location_name'),
        supabase
          .from('store_delivery_zones')
          .select('id, state, zone_name, estimated_delivery_days, active')
          .eq('active', true)
          .order('state'),
        supabase
          .from('store_delivery_rates')
          .select(
            'id, dispatch_location_id, delivery_zone_id, delivery_fee, estimated_delivery_days, active, is_configured'
          ),
      ]);

      if (locationResult.error) throw locationResult.error;
      if (zoneResult.error) throw zoneResult.error;
      if (rateResult.error) throw rateResult.error;

      const nextLocations = locationResult.data || [];
      const nextZones = zoneResult.data || [];
      const nextRates = rateResult.data || [];

      setLocations(nextLocations);
      setZones(nextZones);
      setRates(nextRates);

      setSelectedLocationId((current) => {
        if (current && nextLocations.some((item) => item.id === current)) {
          return current;
        }

        return nextLocations[0]?.id || '';
      });

      const nextDrafts = {};
      nextZones.forEach((zone) => {
        const existing = nextRates.find(
          (rate) =>
            rate.delivery_zone_id === zone.id &&
            rate.dispatch_location_id ===
              (selectedLocationId || nextLocations[0]?.id)
        );

        nextDrafts[zone.id] = {
          delivery_fee: existing ? String(existing.delivery_fee) : '',
          estimated_delivery_days: existing
            ? String(existing.estimated_delivery_days)
            : String(zone.estimated_delivery_days || 1),
        };
      });

      setDrafts(nextDrafts);
    } catch (loadError) {
      console.error('Delivery rates could not be loaded:', loadError);
      setError(
        loadError.message ||
          'Could not load delivery rates. Check your database permissions and try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedLocationId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedLocation = useMemo(
    () => locations.find((item) => item.id === selectedLocationId) || null,
    [locations, selectedLocationId]
  );

  const currentRates = useMemo(
    () =>
      rates.filter(
        (rate) => rate.dispatch_location_id === selectedLocationId
      ),
    [rates, selectedLocationId]
  );

  const rateByZone = useMemo(() => {
    const map = new Map();
    currentRates.forEach((rate) => map.set(rate.delivery_zone_id, rate));
    return map;
  }, [currentRates]);

  const configuredCount = currentRates.filter(
    (rate) => rate.is_configured && rate.active
  ).length;

  const inactiveCount = currentRates.filter(
    (rate) => rate.is_configured && !rate.active
  ).length;

  const unconfiguredCount = zones.length - currentRates.filter(
    (rate) => rate.is_configured
  ).length;

  const filteredZones = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return zones;

    return zones.filter((zone) =>
      String(zone.state || zone.zone_name || '')
        .toLowerCase()
        .includes(term)
    );
  }, [zones, search]);

  function updateDraft(zoneId, field, value) {
    setDrafts((current) => ({
      ...current,
      [zoneId]: {
        ...(current[zoneId] || {}),
        [field]: value,
      },
    }));
  }

  function handleLocationChange(value) {
    setSelectedLocationId(value);
    setSearch('');
    setNotice('');
    setError('');

    const nextDrafts = {};
    zones.forEach((zone) => {
      const existing = rates.find(
        (rate) =>
          rate.delivery_zone_id === zone.id &&
          rate.dispatch_location_id === value
      );

      nextDrafts[zone.id] = {
        delivery_fee: existing ? String(existing.delivery_fee) : '',
        estimated_delivery_days: existing
          ? String(existing.estimated_delivery_days)
          : String(zone.estimated_delivery_days || 1),
      };
    });

    setDrafts(nextDrafts);
  }

  async function saveRate(zone) {
    if (!selectedLocationId) {
      setError('Select a dispatch location first.');
      return;
    }

    const draft = drafts[zone.id] || {};
    const feeText = String(draft.delivery_fee ?? '').trim();
    const daysText = String(draft.estimated_delivery_days ?? '').trim();
    const fee = Number(feeText);
    const days = Number(daysText);

    if (feeText === '' || !Number.isFinite(fee) || fee < 0) {
      setError(`Enter a valid delivery fee for ${zone.state}.`);
      return;
    }

    if (
      daysText === '' ||
      !Number.isInteger(days) ||
      days < 1 ||
      days > 90
    ) {
      setError(
        `Estimated delivery days for ${zone.state} must be a whole number from 1 to 90.`
      );
      return;
    }

    setSavingId(zone.id);
    setError('');
    setNotice('');

    try {
      const { data, error: saveError } = await supabase
        .from('store_delivery_rates')
        .upsert(
          {
            dispatch_location_id: selectedLocationId,
            delivery_zone_id: zone.id,
            delivery_fee: fee,
            estimated_delivery_days: days,
            active: true,
            is_configured: true,
          },
          {
            onConflict: 'dispatch_location_id,delivery_zone_id',
          }
        )
        .select(
          'id, dispatch_location_id, delivery_zone_id, delivery_fee, estimated_delivery_days, active, is_configured'
        )
        .single();

      if (saveError) throw saveError;

      setRates((current) => {
        const withoutOld = current.filter(
          (rate) =>
            !(
              rate.dispatch_location_id === selectedLocationId &&
              rate.delivery_zone_id === zone.id
            )
        );

        return [...withoutOld, data];
      });

      setNotice(
        `${zone.state} delivery rate saved for ${selectedLocation?.location_name || 'this dispatch location'}.`
      );
    } catch (saveError) {
      console.error('Delivery rate save failed:', saveError);
      setError(
        saveError.message ||
          'Could not save this delivery rate. Please try again.'
      );
    } finally {
      setSavingId('');
    }
  }

  async function toggleRate(rate) {
    if (!rate?.is_configured) return;

    setTogglingId(rate.id);
    setError('');
    setNotice('');

    try {
      const { data, error: updateError } = await supabase
        .from('store_delivery_rates')
        .update({ active: !rate.active })
        .eq('id', rate.id)
        .select(
          'id, dispatch_location_id, delivery_zone_id, delivery_fee, estimated_delivery_days, active, is_configured'
        )
        .single();

      if (updateError) throw updateError;

      setRates((current) =>
        current.map((item) => (item.id === data.id ? data : item))
      );

      setNotice(
        `${data.active ? 'Delivery rate activated' : 'Delivery rate deactivated'} successfully.`
      );
    } catch (updateError) {
      console.error('Delivery rate status update failed:', updateError);
      setError(
        updateError.message ||
          'Could not update the delivery rate status.'
      );
    } finally {
      setTogglingId('');
    }
  }

  if (loading) {
    return (
      <div className="vd-delivery-loading">
        <span className="vd-delivery-spinner" />
        <span>Loading delivery locations and rates…</span>
      </div>
    );
  }

  return (
    <div className="vd-delivery-page">
      <div className="vd-delivery-heading">
        <div>
          <span className="vd-delivery-eyebrow">VALUEDAM STORE</span>
          <h2>Delivery Rate Management</h2>
          <p>
            Configure delivery charges and estimated delivery times for each
            dispatch location.
          </p>
        </div>

        <button
          type="button"
          className="vd-delivery-refresh"
          onClick={loadData}
          disabled={loading || Boolean(savingId) || Boolean(togglingId)}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="vd-delivery-alert vd-delivery-alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="vd-delivery-alert vd-delivery-alert-success" role="status">
          <CheckCircle2 size={18} />
          <span>{notice}</span>
        </div>
      )}

      {locations.length === 0 ? (
        <div className="vd-delivery-empty">
          <MapPin size={28} />
          <h3>No active dispatch locations</h3>
          <p>Activate a dispatch location before configuring delivery rates.</p>
        </div>
      ) : (
        <>
          <section className="vd-delivery-location-panel">
            <div className="vd-delivery-panel-icon">
              <Truck size={22} />
            </div>

            <div className="vd-delivery-location-content">
              <label htmlFor="vd-delivery-location">
                Dispatch origin
              </label>
              <select
                id="vd-delivery-location"
                value={selectedLocationId}
                onChange={(event) => handleLocationChange(event.target.value)}
              >
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.location_name} — {location.city}, {location.state}
                  </option>
                ))}
              </select>
              {selectedLocation && (
                <p>
                  Delivery charges below will apply to orders dispatched from{' '}
                  <strong>{selectedLocation.location_name}</strong>.
                </p>
              )}
            </div>
          </section>

          <section className="vd-delivery-stats">
            <div className="vd-delivery-stat">
              <span className="vd-delivery-stat-icon configured">
                <CheckCircle2 size={18} />
              </span>
              <div>
                <strong>{configuredCount}</strong>
                <span>Configured & active</span>
              </div>
            </div>

            <div className="vd-delivery-stat">
              <span className="vd-delivery-stat-icon pending">
                <Clock3 size={18} />
              </span>
              <div>
                <strong>{unconfiguredCount}</strong>
                <span>Not configured</span>
              </div>
            </div>

            <div className="vd-delivery-stat">
              <span className="vd-delivery-stat-icon inactive">
                <Package size={18} />
              </span>
              <div>
                <strong>{inactiveCount}</strong>
                <span>Configured but inactive</span>
              </div>
            </div>
          </section>

          <section className="vd-delivery-rates-panel">
            <div className="vd-delivery-rates-toolbar">
              <div>
                <h3>Destination delivery rates</h3>
                <p>
                  {zones.length} destinations available for this dispatch
                  origin.
                </p>
              </div>

              <label className="vd-delivery-search">
                <Search size={17} />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Find a state…"
                  aria-label="Search destination states"
                />
              </label>
            </div>

            <div className="vd-delivery-table-wrap">
              <table className="vd-delivery-table">
                <thead>
                  <tr>
                    <th>Destination state</th>
                    <th>Delivery fee (₦)</th>
                    <th>Estimated days</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredZones.map((zone) => {
                    const rate = rateByZone.get(zone.id);
                    const configured = Boolean(rate?.is_configured);
                    const draft = drafts[zone.id] || {};

                    return (
                      <tr key={zone.id}>
                        <td>
                          <strong>
                            {zone.state || zone.zone_name || 'Unknown state'}
                          </strong>
                          {zone.state === 'Federal Capital Territory' && (
                            <small>FCT</small>
                          )}
                        </td>

                        <td>
                          <div className="vd-delivery-input-wrap">
                            <span>₦</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              inputMode="decimal"
                              value={draft.delivery_fee ?? ''}
                              onChange={(event) =>
                                updateDraft(
                                  zone.id,
                                  'delivery_fee',
                                  event.target.value
                                )
                              }
                              aria-label={`Delivery fee for ${zone.state}`}
                              placeholder="Enter fee"
                            />
                          </div>
                        </td>

                        <td>
                          <div className="vd-delivery-days-wrap">
                            <input
                              type="number"
                              min="1"
                              max="90"
                              step="1"
                              inputMode="numeric"
                              value={draft.estimated_delivery_days ?? ''}
                              onChange={(event) =>
                                updateDraft(
                                  zone.id,
                                  'estimated_delivery_days',
                                  event.target.value
                                )
                              }
                              aria-label={`Estimated delivery days for ${zone.state}`}
                            />
                            <span>days</span>
                          </div>
                        </td>

                        <td>
                          {configured ? (
                            <span
                              className={`vd-delivery-status ${
                                rate.active ? 'is-active' : 'is-inactive'
                              }`}
                            >
                              {rate.active ? 'Active' : 'Inactive'}
                            </span>
                          ) : (
                            <span className="vd-delivery-status is-pending">
                              Not configured
                            </span>
                          )}
                        </td>

                        <td>
                          <div className="vd-delivery-row-actions">
                            <button
                              type="button"
                              className="vd-delivery-save"
                              onClick={() => saveRate(zone)}
                              disabled={
                                savingId === zone.id ||
                                Boolean(savingId) ||
                                Boolean(togglingId)
                              }
                            >
                              {savingId === zone.id ? (
                                <span className="vd-delivery-button-spinner" />
                              ) : (
                                <Save size={15} />
                              )}
                              {savingId === zone.id ? 'Saving' : 'Save'}
                            </button>

                            {configured && (
                              <button
                                type="button"
                                className={`vd-delivery-toggle ${
                                  rate.active ? 'turn-off' : 'turn-on'
                                }`}
                                onClick={() => toggleRate(rate)}
                                disabled={
                                  togglingId === rate.id ||
                                  Boolean(savingId) ||
                                  Boolean(togglingId)
                                }
                              >
                                {togglingId === rate.id
                                  ? 'Updating…'
                                  : rate.active
                                    ? 'Deactivate'
                                    : 'Activate'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredZones.length === 0 && (
                    <tr>
                      <td colSpan="5" className="vd-delivery-no-results">
                        No destination state matches your search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="vd-delivery-note">
              <AlertCircle size={17} />
              <p>
                Only rates that have been saved and marked configured can be
                used at checkout. Saving a fee of ₦0 explicitly means delivery
                is free for that destination from this dispatch origin.
                Deactivated rates will not be offered to customers.
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
