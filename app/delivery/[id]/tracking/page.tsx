'use client';

import { FocusShell } from '@/components/shell/FocusShell';
import { Skeleton } from '@/components/ui/layout';
import { ErrorState, Loading } from '@/components/ui/states';
import { CopyCode } from '@/components/ui/copy-code'
import { translate, lazyValue } from '@/lib/i18n/global'
import { TrackLink } from '@/components/ui/track-link'
import { DeliveryStateChain } from '@/components/delivery/DeliveryStateChain'
import { useT } from '@/context/I18nContext'
import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Package, MapPin, Clock, CheckCircle2, Truck, Phone,
  User, ArrowLeft, Star, ChevronRight, Navigation,
  Weight, Box, Calendar, RefreshCw, AlertCircle, ShieldAlert,
} from 'lucide-react';
import {
  getAnnouncementTracking,
  TrackingResponseDTO,
  DeliveryStatus,
  normalizeStatus,
} from '@/services/deliveryService';
import { useAuth } from '@/context/AuthContext';
import { applyLiveTrackingEvent, startLiveTracking } from '@/lib/liveTracking';
import { isTrackingFinal } from '@/lib/deliveryStatus';
import { DeliveryProofsGallery } from '@/components/freelancer/DeliveryProofsGallery';
import { getRoute } from '@/services/routing';
import { appLocale } from '@/lib/formatDate'
import { hasDelivery } from '@/lib/supportMissions';

// ── Dynamic map import (SSR-safe) ─────────────────────────────────────────────
const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full bg-gradient-to-br from-orange-50 to-orange-100 animate-pulse flex items-center justify-center">
      <div className="flex flex-col items-center gap-2 text-orange-400">
        <Navigation className="w-8 h-8 animate-bounce" />
        <span className="text-sm font-medium">{translate('livraison.id.suivi.map_loading')}</span>
      </div>
    </div>
  ),
});

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<DeliveryStatus, { label: string; color: string; bg: string; icon: React.ReactNode }> = lazyValue(() => {
  return (
({
  PENDING:    { label: translate('admin.en_attente'),      color: 'text-amber-700',  bg: 'bg-amber-50 border-amber-200',   icon: <Clock className="w-4 h-4" /> },
  PICKED_UP:  { label: translate('livraison.id.suivi.colis_recupere'), color: 'text-blue-700',   bg: 'bg-blue-50 border-blue-200',     icon: <Package className="w-4 h-4" /> },
  IN_TRANSIT: { label: translate('livraison.id.suivi.en_route'),        color: 'text-orange-700', bg: 'bg-primary/10 border-orange-200', icon: <Truck className="w-4 h-4" /> },
  DELIVERED:  { label: translate('livraison.id.suivi.livre'),         color: 'text-green-700',  bg: 'bg-green-50 border-green-200',   icon: <CheckCircle2 className="w-4 h-4" /> },
  CANCELLED:  { label: translate('livraison.id.suivi.annulee'),         color: 'text-red-700',    bg: 'bg-red-50 border-red-200',       icon: <AlertCircle className="w-4 h-4" /> },
  AT_RELAY_HUB:       { label: translate('livraison.id.suivi.au_point_relais'),        color: 'text-blue-700',  bg: 'bg-blue-50 border-blue-200',     icon: <Package className="w-4 h-4" /> },
  AT_RELAY_POINT:     { label: translate('livraison.id.suivi.au_point_relais'),        color: 'text-blue-700',  bg: 'bg-blue-50 border-blue-200',     icon: <Package className="w-4 h-4" /> },
  ASSIGNED:           { label: translate('livraison.id.suivi.livreur_affecte'),         color: 'text-blue-700',  bg: 'bg-blue-50 border-blue-200',     icon: <Truck className="w-4 h-4" /> },
  OUT_FOR_DELIVERY:   { label: translate('services.deliverylifecycle.status_out_for_delivery'), color: 'text-orange-700', bg: 'bg-primary/10 border-orange-200', icon: <Truck className="w-4 h-4" /> },
  DELIVERY_ATTEMPT_FAILED: { label: translate('services.deliverylifecycle.status_attempt_failed'), color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: <AlertCircle className="w-4 h-4" /> },
  INCIDENT_REPORTED:  { label: translate('services.deliverylifecycle.status_incident_reported'), color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: <ShieldAlert className="w-4 h-4" /> },
  INCIDENT_HANDOVER:  { label: translate('services.deliverylifecycle.status_incident_handover'), color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: <ShieldAlert className="w-4 h-4" /> },
  FAILED:             { label: translate('livraison.id.suivi.livraison_echouee'),      color: 'text-red-700',   bg: 'bg-red-50 border-red-200',       icon: <AlertCircle className="w-4 h-4" /> },
  PAUSED_BY_INCIDENT: { label: translate('livraison.id.suivi.suspendue_incident'),   color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200',   icon: <ShieldAlert className="w-4 h-4" /> },
  TIMED_OUT:          { label: translate('livraison.id.suivi.delai_depasse'),          color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200',   icon: <Clock className="w-4 h-4" /> },
  DELIVERY_FAILED:    { label: translate('livraison.id.suivi.parcel_delivery_failed'), color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: <AlertCircle className="w-4 h-4" /> },
  UNDER_DISPUTE:      { label: translate('livraison.id.suivi.parcel_under_dispute'), color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: <ShieldAlert className="w-4 h-4" /> },
  RETURN_REQUESTED:   { label: translate('livraison.id.suivi.parcel_return_requested'), color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: <Package className="w-4 h-4" /> },
  RETURN_IN_TRANSIT:  { label: translate('livraison.id.suivi.parcel_return_in_transit'), color: 'text-orange-700', bg: 'bg-primary/10 border-orange-200', icon: <Truck className="w-4 h-4" /> },
  RETURNED:           { label: translate('livraison.id.suivi.parcel_returned'), color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200', icon: <Package className="w-4 h-4" /> },
  LOST:               { label: translate('livraison.id.suivi.parcel_lost'), color: 'text-red-700', bg: 'bg-red-50 border-red-200', icon: <AlertCircle className="w-4 h-4" /> },
  DAMAGED:            { label: translate('livraison.id.suivi.parcel_damaged'), color: 'text-red-700', bg: 'bg-red-50 border-red-200', icon: <AlertCircle className="w-4 h-4" /> },
  SLA_BREACHED:       { label: translate('livraison.id.suivi.retard_de_livraison'),    color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200',   icon: <Clock className="w-4 h-4" /> },
})
  )
});

/** Position de l'état sur la frise (−1 : livraison arrêtée, hors frise). */
function timelineIndex(status: DeliveryStatus): number {
  switch (status) {
    case 'PENDING': case 'ASSIGNED': return 0;
    case 'PICKED_UP': return 1;
    case 'IN_TRANSIT': case 'AT_RELAY_HUB': case 'AT_RELAY_POINT': case 'OUT_FOR_DELIVERY':
    case 'DELIVERY_ATTEMPT_FAILED': case 'INCIDENT_REPORTED': case 'PAUSED_BY_INCIDENT': case 'INCIDENT_HANDOVER':
    case 'TIMED_OUT': case 'SLA_BREACHED': return 2;
    case 'DELIVERY_FAILED': case 'UNDER_DISPUTE': case 'RETURN_REQUESTED': case 'RETURN_IN_TRANSIT': case 'DAMAGED': return 2;
    case 'DELIVERED': return 3;
    default: return -1;
  }
}

/** Rafraîchissement REST de secours quand le flux temps réel est coupé. */
const PING_INTERVAL_MS = 30_000;

const TIMELINE: { key: DeliveryStatus; label: string; sub: string }[] = lazyValue(() => {
  return (
([
  { key: 'PENDING',    label: translate('livraison.id.suivi.commande_creee'),  sub: translate('livraison.id.suivi.colis_en_attente_de_prise') },
  { key: 'PICKED_UP', label: translate('livraison.id.suivi.colis_recupere'),   sub: translate('livraison.id.suivi.le_livreur_a_pris_votre') },
  { key: 'IN_TRANSIT',label: translate('livraison.id.suivi.en_route'),          sub: translate('livraison.id.suivi.colis_en_cours_de_livraison') },
  { key: 'DELIVERED', label: translate('livraison.id.suivi.livre_2'),             sub: translate('livraison.id.suivi.colis_remis_au_destinataire') },
])
  )
});


// ── Itinéraire (Core → Yowyob Location & Maps) ───────────────────────────────
async function fetchRoute(from: { lat?: number; lng?: number }, to: { lat?: number; lng?: number }) {
  if (!from.lat || !from.lng || !to.lat || !to.lng) return null;
  try {
    const data = await getRoute(from.lat, from.lng, to.lat, to.lng, 'driving');
    if (data.routes?.[0]?.geometry) {
      return { type: 'Feature' as const, geometry: data.routes[0].geometry, properties: {} };
    }
  } catch { /* repli — la carte trace une ligne droite */ }
  return null;
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function SuiviLivraisonPage() {
  const tr = useT()
  const t = useT()
  const params   = useParams();
  const router   = useRouter();
  const { user } = useAuth() as { user?: { userType?: string } };
  const deliveryId = params?.id as string;

  const [delivery,     setDelivery]     = useState<TrackingResponseDTO | null>(null);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState<string | null>(null);
  const [route,        setRoute]        = useState<any>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefresh,  setLastRefresh]  = useState<Date>(new Date());

  // ── Fetch delivery data ─────────────────────────────────────────────────────
  const loadDelivery = useCallback(async () => {
    if (!deliveryId) return;
    try {
      setError(null);
      const data = await getAnnouncementTracking(deliveryId);
      setDelivery(data);
      // Load route after we have coordinates
      if (data.from.lat && data.to.lat) {
        setRouteLoading(true);
        const r = await fetchRoute(data.from, data.to);
        setRoute(r);
        setRouteLoading(false);
      }
    } catch (err: any) {
      setError(tr('livraison.id.suivi.impossible_de_charger_les_donnees'));
    } finally {
      setLoading(false);
    }
  }, [deliveryId]);

  useEffect(() => { loadDelivery(); }, [loadDelivery]);

  // ── Live tracking: SSE by tracking code + periodic REST ping as a safety net ──
  const trackingCode = delivery?.trackingCode;
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!trackingCode) return;
    const stop = startLiveTracking(
      trackingCode,
      () => (typeof window !== 'undefined' ? localStorage.getItem('token') : null),
      (ev) => {
        setDelivery((prev) => (prev ? applyLiveTrackingEvent(prev, ev) : prev));
        setLastRefresh(new Date());
      },
      (st) => setLive(st === 'open'),
    );
    return () => { stop(); setLive(false); };
  }, [trackingCode]);

  useEffect(() => {
    const final = delivery && isTrackingFinal(delivery.status);
    if (!deliveryId || final) return;
    const timer = setInterval(() => { void loadDelivery(); setLastRefresh(new Date()); }, PING_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [deliveryId, delivery?.status, loadDelivery]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadDelivery();
    setLastRefresh(new Date());
    setTimeout(() => setIsRefreshing(false), 700);
  };

  // ── Loading state ────────────────────────────────────────
  if (loading) {
    return (
      <FocusShell back={{ href: '/user', label: tr('send.back_dashboard') }}>
        <Loading><Skeleton className="h-24 w-full" /><Skeleton className="mt-4 h-80 w-full" /></Loading>
      </FocusShell>
    );
  }

  // ── Error state ────────────────────────────────────────────
  if (error || !delivery) {
    return (
      <FocusShell back={{ href: '/user', label: tr('send.back_dashboard') }}>
        <ErrorState error={new Error(error || tr('livraison.id.suivi.livraison_introuvable'))} onRetry={handleRefresh} retrying={isRefreshing} />
      </FocusShell>
    );
  }

  const statusIndex = timelineIndex(delivery.status);
  const statusConf  = STATUS_CONFIG[delivery.status] ?? STATUS_CONFIG['PENDING'];

  const markers = [
    ...(delivery.from.lat && delivery.from.lng
      ? [{ position: [delivery.from.lat, delivery.from.lng] as [number, number], label: `📦 ${delivery.from.label}`, color: '#f97316' }]
      : []),
    ...(delivery.to.lat && delivery.to.lng
      ? [{ position: [delivery.to.lat, delivery.to.lng] as [number, number], label: `📍 ${delivery.to.label}`, color: '#22c55e' }]
      : []),
  ];

  if (delivery.freelancerLatitude != null && delivery.freelancerLongitude != null
      && delivery.status !== 'DELIVERED') {
    markers.push({
      position: [delivery.freelancerLatitude, delivery.freelancerLongitude] as [number, number],
      label: `🛵 ${delivery.livreur.prenom}`, color: '#3b82f6',
    });
  }

  const mapCenter: [number, number] = (delivery.from.lat && delivery.to.lat)
    ? [(delivery.from.lat + delivery.to.lat) / 2, (delivery.from.lng! + delivery.to.lng!) / 2]
    : [4.05, 9.70]; // Douala fallback

  return (
    <div className="min-h-screen bg-muted flex flex-col">

      {/* Header */}
      <header className="bg-card border-b border-border sticky top-0 z-40 shadow-sm">
        <div className="w-full px-4 sm:px-6 xl:px-10 py-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="w-9 h-9 rounded-xl bg-muted hover:bg-muted flex items-center justify-center transition-colors">
            <ArrowLeft className="w-4 h-4 text-muted-foreground" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="font-bold text-foreground text-base">{t('livraison.id.suivi.suivi_de_livraison')}</h1>
            {delivery.trackingCode
              ? <div className="mt-0.5 flex flex-wrap items-center gap-2"><CopyCode value={delivery.trackingCode} what={t('ui.copy.what_tracking')} size="sm" /><TrackLink code={delivery.trackingCode} /></div>
              : <p className="text-xs text-muted-foreground truncate">{deliveryId}</p>}
          </div>
          <button onClick={handleRefresh} className="w-9 h-9 rounded-xl bg-primary/10 hover:bg-primary/15 flex items-center justify-center transition-colors">
            <RefreshCw className={`w-4 h-4 text-orange-600 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      <main className="grid flex-1 w-full items-start gap-4 px-4 py-4 sm:px-6 xl:grid-cols-2 xl:px-10">

        {/* Status badge */}
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          className={`xl:col-span-2 flex items-center gap-3 px-4 py-3 rounded-2xl border ${statusConf.bg}`}>
          <div className={`${statusConf.color} flex-shrink-0`}>{statusConf.icon}</div>
          <div className="flex-1">
            <p className={`font-bold text-sm ${statusConf.color}`}>{statusConf.label}</p>
            {(delivery.status === 'IN_TRANSIT' || delivery.status === 'OUT_FOR_DELIVERY' || delivery.status === 'AT_RELAY_HUB' || delivery.status === 'AT_RELAY_POINT') && (
              <p className="text-xs text-muted-foreground mt-0.5">
                {delivery.estimatedArrival && <>Arrivée estimée : <strong>{delivery.estimatedArrival}</strong> · </>}
                {delivery.distance && <>{delivery.distance}</>}
              </p>
            )}
          </div>
          {delivery.status === 'IN_TRANSIT' && (
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-orange-500" />
            </span>
          )}
        </motion.div>

        {/* Map */}
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}
          className="xl:col-span-2 bg-card rounded-2xl overflow-hidden shadow-sm border border-border">
          <div className="h-64 md:h-80">
            {!routeLoading ? (
              <MapView center={mapCenter} zoom={13} markers={markers} route={route} className="h-full" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-orange-50 to-orange-100 animate-pulse flex items-center justify-center">
                <div className="flex flex-col items-center gap-2 text-orange-400">
                  <Navigation className="w-8 h-8 animate-bounce" />
                  <span className="text-sm font-medium">{t('livraison.id.suivi.calcul_du_trajet')}</span>
                </div>
              </div>
            )}
          </div>
          <div className="px-4 py-3 flex items-center gap-3 border-t border-border flex-wrap">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <div className="w-2.5 h-2.5 rounded-full bg-orange-500 flex-shrink-0" />
              <span className="truncate max-w-[130px]">{delivery.from.label}</span>
            </div>
            <div className="w-8 border-t border-dashed border-orange-300 flex-shrink-0" />
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <div className="w-2.5 h-2.5 rounded-full bg-green-500 flex-shrink-0" />
              <span className="truncate max-w-[130px]">{delivery.to.label}</span>
            </div>
            <span className="ml-auto text-xs text-muted-foreground flex-shrink-0 flex items-center gap-1.5">
              <span title={live ? tr('livraison.id.suivi.suivi_en_direct') : tr('livraison.id.suivi.actualisation_periodique')}
                className={`inline-block w-2 h-2 rounded-full ${live ? 'bg-green-500' : 'bg-gray-300'}`} />
              {lastRefresh.toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </motion.div>

        {/* Timeline */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
          className="bg-card rounded-2xl border border-border shadow-sm p-5">
          <h2 className="font-bold text-foreground text-sm mb-4">{t('livraison.id.suivi.etapes_de_livraison')}</h2>
          {TIMELINE.map((step, idx) => {
            const done   = statusIndex > idx;
            const active = statusIndex === idx;
            const isLast = idx === TIMELINE.length - 1;
            return (
              <div key={step.key} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border-2 transition-all ${
                    done ? 'bg-green-500 border-green-500' : active ? 'bg-orange-500 border-orange-500' : 'bg-card border-border'
                  }`}>
                    {done   ? <CheckCircle2 className="w-4 h-4 text-white" />
                            : active ? <span className="w-2.5 h-2.5 rounded-full bg-card animate-pulse" />
                            : <div className="w-2 h-2 rounded-full bg-muted" />}
                  </div>
                  {!isLast && <div className={`w-0.5 h-9 mt-1 ${done ? 'bg-green-400' : 'bg-muted'}`} />}
                </div>
                <div className="pb-4 pt-0.5">
                  <p className={`text-sm font-semibold ${done || active ? 'text-foreground' : 'text-muted-foreground'}`}>{step.label}</p>
                  <p className={`text-xs mt-0.5 ${done || active ? 'text-muted-foreground' : 'text-gray-300'}`}>{step.sub}</p>
                </div>
              </div>
            );
          })}
        </motion.div>

        {/* Chaîne des états (D-418) */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}
          className="bg-card rounded-2xl border border-border shadow-sm p-5">
          <h2 className="font-bold text-foreground text-sm mb-4">{t('ui.chain.title')}</h2>
          <DeliveryStateChain
            announcementId={deliveryId}
            refreshKey={delivery.status}
            labelOf={(status) => STATUS_CONFIG[normalizeStatus(status)]?.label ?? String(status)}
            courier={{ id: delivery.livreur.id, name: `${delivery.livreur.prenom} ${delivery.livreur.nom}`.trim() }}
            trackingCode={delivery.trackingCode}
          />
        </motion.div>

        {/* Livreur */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          className="bg-card rounded-2xl border border-border shadow-sm p-5">
          <h2 className="font-bold text-foreground text-sm mb-4 flex items-center gap-2">
            <Truck className="w-4 h-4 text-orange-500" /> {t('livraison.id.suivi.votre_livreur')}
          </h2>
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-orange-100 flex items-center justify-center flex-shrink-0">
              <User className="w-7 h-7 text-orange-500" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-foreground">{delivery.livreur.prenom} {delivery.livreur.nom}</p>
              {delivery.livreur.vehicule && (
                <p className="text-xs text-muted-foreground mt-0.5 truncate">{delivery.livreur.vehicule}</p>
              )}
              {delivery.livreur.rating !== undefined && (
                <div className="flex items-center gap-0.5 mt-1">
                  {[1,2,3,4,5].map(s => (
                    <Star key={s} className={`w-3 h-3 ${s <= Math.round(delivery.livreur.rating!) ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`} />
                  ))}
                  <span className="text-xs text-muted-foreground ml-1">{delivery.livreur.rating.toFixed(1)}</span>
                </div>
              )}
            </div>
            {delivery.livreur.telephone && (
              <a href={`tel:${delivery.livreur.telephone}`}
                className="w-11 h-11 rounded-xl bg-green-500 hover:bg-green-600 flex items-center justify-center transition-colors shadow-sm">
                <Phone className="w-5 h-5 text-white" />
              </a>
            )}
          </div>
        </motion.div>

        {/* Colis */}
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
          className="bg-card rounded-2xl border border-border shadow-sm p-5">
          <h2 className="font-bold text-foreground text-sm mb-4 flex items-center gap-2">
            <Package className="w-4 h-4 text-orange-500" /> {t('livraison.id.suivi.details_du_colis')}
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              { icon: <Box className="w-3.5 h-3.5" />,      label: tr('freelancer.designation'), value: delivery.colis.designation },
              { icon: <Weight className="w-3.5 h-3.5" />,   label: tr('freelancer.poids'),       value: delivery.colis.poids ?? '—' },
              { icon: <MapPin className="w-3.5 h-3.5" />,   label: tr('livraison.id.suivi.dimensions'),  value: delivery.colis.dimensions ?? '—' },
              { icon: <Calendar className="w-3.5 h-3.5" />, label: tr('livraison.id.suivi.creee_le'),    value: new Date(delivery.createdAt).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) },
            ].map((item, i) => (
              <div key={i} className="bg-muted rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-muted-foreground text-xs mb-1">{item.icon}{item.label}</div>
                <p className="text-sm font-semibold text-foreground truncate">{item.value}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Preuves de remise (photos, signature) */}
        {(delivery.deliveryId || delivery.id) && ['PICKED_UP', 'IN_TRANSIT', 'AT_RELAY_HUB', 'AT_RELAY_POINT', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(String(delivery.status)) && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
            className="bg-card rounded-2xl border border-border shadow-sm p-5 space-y-3">
            <h2 className="font-bold text-foreground text-sm">{t('livraison.id.suivi.preuves_du_livreur')}</h2>
            <DeliveryProofsGallery deliveryId={String(delivery.deliveryId || delivery.id)} />
          </motion.div>
        )}

        {/* CTA Support contextuel : une livraison existe seulement une fois le livreur choisi (D-408) */}
        {hasDelivery(delivery) && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28 }}
          className="bg-card rounded-2xl border border-border shadow-sm p-5 space-y-3">
          <h2 className="font-bold text-foreground text-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-orange-500" /> {t('livraison.id.suivi.un_probleme_sur_cette_livraison')}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t('livraison.id.suivi.ouvrez_le_hub_support_pour')}
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            {user?.userType === 'LIVREUR' && (
              <button
                type="button"
                onClick={() => {
                  const missionId = delivery.deliveryId || delivery.id
                  const qs = new URLSearchParams({
                    tab: 'support',
                    action: 'incident',
                    missionId,
                  })
                  if (delivery.trackingCode) qs.set('trackingCode', delivery.trackingCode)
                  router.push(`/freelancer?${qs.toString()}`)
                }}
                className="flex-1 border border-border rounded-xl py-3 px-4 text-sm font-semibold hover:border-orange-300 transition-colors"
              >
                {t('freelancer.signaler_un_incident')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const base = user?.userType === 'LIVREUR' ? '/freelancer' : '/user'
                const action = user?.userType === 'LIVREUR' ? 'incident' : 'dispute'
                const missionId = delivery.deliveryId || delivery.id
                const qs = new URLSearchParams({ tab: 'support', action, missionId })
                if (delivery.trackingCode) qs.set('trackingCode', delivery.trackingCode)
                router.push(`${base}?${qs.toString()}`)
              }}
              className="flex-1 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-xl py-3 px-4 text-sm font-bold flex items-center justify-center gap-2"
            >
              <ShieldAlert className="w-4 h-4" />
              {user?.userType === 'LIVREUR' ? tr('livraison.id.suivi.ouvrir_le_support') : tr('freelancer.ouvrir_un_litige')}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
        )}

        {/* CTA notation — uniquement si livré */}
        <AnimatePresence>
          {delivery.status === 'DELIVERED' && (
            <motion.div initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
              className="bg-gradient-to-r from-orange-500 to-orange-600 rounded-2xl p-5 shadow-lg">
              <p className="text-white font-bold text-base mb-1">{t('livraison.id.suivi.livraison_terminee')}</p>
              <p className="text-orange-100 text-sm mb-4">{t('livraison.id.suivi.notez_cette_livraison_pour_aider')}</p>
              <button
                onClick={() => router.push(`/delivery/${deliveryId}/rating?role=client`)}
                className="w-full bg-card text-orange-600 font-bold py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-primary/10 transition-colors">
                <Star className="w-4 h-4 fill-orange-500 text-orange-500" />
                {t('livraison.id.suivi.noter_la_livraison')}
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="h-6" />
      </main>
    </div>
  );
}
