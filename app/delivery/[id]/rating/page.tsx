'use client';

import { useT } from '@/context/I18nContext'
import React, { useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Star, ArrowLeft, Send, CheckCircle2,
  Truck, User, MessageSquare, Loader2,
} from 'lucide-react';
import { ratingErrorMessage, submitRating } from '@/services/deliveryService';
import { useAuth } from '@/context/AuthContext';


// ── Types ─────────────────────────────────────────────────────────────────────
type Role = 'client' | 'livreur';

// ── Star rating component ─────────────────────────────────────────────────────
function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const tr = useT()
  const [hovered, setHovered] = useState(0);
  const labels: Record<number, string> = {
    1: tr('livraison.id.notation.tres_mauvais'), 2: 'Mauvais', 3: 'Moyen', 4: 'Bien', 5: 'Excellent !',
  };
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-2">
        {[1, 2, 3, 4, 5].map(star => (
          <button key={star} type="button"
            onClick={() => onChange(star)}
            onMouseEnter={() => setHovered(star)}
            onMouseLeave={() => setHovered(0)}
            className="transition-transform hover:scale-125 active:scale-110 focus:outline-none">
            <Star className={`w-10 h-10 transition-colors duration-150 ${
              star <= (hovered || value)
                ? 'fill-amber-400 text-amber-400 drop-shadow-sm'
                : 'text-gray-300'
            }`} />
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        {(hovered || value) > 0 && (
          <motion.p key={hovered || value}
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="text-sm font-semibold text-amber-600">
            {labels[hovered || value]}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Success screen ────────────────────────────────────────────────────────────
function SuccessScreen({ role, router }: { role: Role; router: any }) {
  const t = useT()
  return (
    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
      className="min-h-screen bg-muted flex flex-col items-center justify-center px-4 text-center">
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
        transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
        className="w-24 h-24 rounded-full bg-green-100 flex items-center justify-center mb-6">
        <CheckCircle2 className="w-12 h-12 text-green-500" />
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
        <h1 className="text-2xl font-extrabold text-foreground mb-2">{t('livraison.id.notation.merci_pour_votre_avis')}</h1>
        <p className="text-muted-foreground text-sm max-w-xs mx-auto mb-8">
          {t('livraison.id.notation.votre_note_a_bien_ete')}
        </p>
        <button
          onClick={() => router.push(role === 'client' ? '/user' : '/freelancer')}
          className="px-8 py-3 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl transition-colors shadow-md">
          {t('abonnements.retour_a_l_accueil')}
        </button>
      </motion.div>
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function NotationPage() {
  const tr = useT()
  const t = useT()
  const params       = useParams();
  const router       = useRouter();
  const searchParams = useSearchParams();
  const { user }     = useAuth() as {
    user?: { actorId?: string; id?: string; clientId?: string; deliveryPersonId?: string }
  };

  const deliveryId = params?.id as string;
  const role: Role = (searchParams.get('role') as Role) || 'client';

  const [rating,    setRating]    = useState(0);
  const [comment,   setComment]   = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading,   setLoading]   = useState(false);
  const [apiError,  setApiError]  = useState<string | null>(null);

  const isClient = role === 'client';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0 || !deliveryId) return;
    const evaluatorId = user?.actorId || user?.deliveryPersonId || user?.clientId || user?.id;
    if (!evaluatorId) {
      setApiError(tr('livraison.id.notation.session_invalide_reconnectez_vous_pour'));
      return;
    }
    setLoading(true);
    setApiError(null);
    try {
      await submitRating({
        announcementId: deliveryId,
        role,
        rating,
        comment: comment.trim() || undefined,
        evaluatorId,
      });
      setSubmitted(true);
    } catch (err: any) {
      setApiError(ratingErrorMessage(err) || err?.message || tr('livraison.id.notation.une_erreur_est_survenue_veuillez'));
    } finally {
      setLoading(false);
    }
  };

  if (submitted) return <SuccessScreen role={role} router={router} />;

  return (
    <div className="min-h-screen bg-muted flex flex-col">

      {/* Header */}
      <header className="bg-card border-b border-border sticky top-0 z-40 shadow-sm">
        <div className="w-full px-4 sm:px-6 xl:px-10 py-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="w-9 h-9 rounded-xl bg-muted hover:bg-muted flex items-center justify-center transition-colors">
            <ArrowLeft className="w-4 h-4 text-muted-foreground" />
          </button>
          <div className="flex-1">
            <h1 className="font-bold text-foreground text-base">{t('livraison.id.notation.evaluation')}</h1>
            <p className="text-xs text-muted-foreground truncate">{deliveryId}</p>
          </div>
          {/* Role switcher */}
          <div className="flex bg-muted rounded-lg p-0.5 gap-0.5 text-xs">
            <button
              onClick={() => router.push(`/delivery/${deliveryId}/rating?role=client`)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-all ${role === 'client' ? 'bg-card text-orange-600 shadow-sm' : 'text-muted-foreground'}`}>
              {t('admin.client')}
            </button>
            <button
              onClick={() => router.push(`/delivery/${deliveryId}/rating?role=livreur`)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-all ${role === 'livreur' ? 'bg-card text-blue-600 shadow-sm' : 'text-muted-foreground'}`}>
              {t('admin.livreur')}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-6">
        <form onSubmit={handleSubmit} className="space-y-5">

          {/* Cible de la notation */}
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="bg-card rounded-2xl border border-border shadow-sm p-5 flex items-center gap-4">
            <div className={`w-16 h-16 rounded-2xl ${isClient ? 'bg-orange-100' : 'bg-blue-100'} flex items-center justify-center flex-shrink-0`}>
              {isClient
                ? <Truck className="w-7 h-7 text-orange-500" />
                : <User  className="w-7 h-7 text-blue-500"   />}
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-0.5">
                {isClient ? tr('livraison.id.notation.vous_notez_votre_livreur') : tr('livraison.id.notation.vous_notez_votre_client')}
              </p>
              <p className="font-bold text-foreground text-lg">{t('livraison.id.notation.livraison', { deliveryId })}</p>
            </div>
          </motion.div>

          {/* Étoiles */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
            className="bg-card rounded-2xl border border-border shadow-sm p-6">
            <h2 className="font-bold text-foreground text-sm mb-1 text-center">
              {isClient ? tr('livraison.id.notation.notez_votre_livreur') : tr('livraison.id.notation.notez_votre_client')}
            </h2>
            <p className="text-xs text-muted-foreground text-center mb-5">{t('livraison.id.notation.selectionnez_une_note_de_1')}</p>
            <StarRating value={rating} onChange={setRating} />
            {rating === 0 && (
              <p className="text-center text-xs text-muted-foreground mt-3">{t('livraison.id.notation.appuyez_sur_une_etoile_pour')}</p>
            )}
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="bg-card rounded-2xl border border-border shadow-sm p-5">
            <label className="font-bold text-foreground text-sm mb-1 block">
              <span className="flex items-center gap-2"><MessageSquare className="w-4 h-4 text-orange-500" />{t('livraison.id.notation.commentaire')}</span>
            </label>
            <p className="text-xs text-muted-foreground mb-3">{t('livraison.id.notation.partagez_votre_experience_optionnel')}</p>
            <textarea
              value={comment}
              onChange={e => setComment(e.target.value)}
              placeholder={isClient
                ? tr('livraison.id.notation.ex_livreur_tres_ponctuel_colis')
                : tr('livraison.id.notation.ex_client_disponible_adresse_facile')}
              maxLength={400}
              rows={4}
              className="w-full rounded-xl border border-border px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground resize-none focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition-all bg-muted"
            />
            <p className="text-xs text-muted-foreground text-right mt-1">{comment.length}/400</p>
          </motion.div>

          {/* Erreur API */}
          {apiError && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600">
              {apiError}
            </div>
          )}

          {/* Bouton submit */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}>
            <button type="submit" disabled={rating === 0 || loading}
              className={`w-full py-4 rounded-2xl font-bold text-base flex items-center justify-center gap-2 transition-all shadow-md ${
                rating > 0 && !loading
                  ? 'bg-orange-500 hover:bg-orange-600 text-white active:scale-[0.98]'
                  : 'bg-muted text-muted-foreground cursor-not-allowed'
              }`}>
              {loading ? (
                <><Loader2 className="w-5 h-5 animate-spin" />Envoi en cours…</>
              ) : (
                <><Send className="w-5 h-5" />Envoyer mon avis</>
              )}
            </button>
            {rating === 0 && (
              <p className="text-center text-xs text-muted-foreground mt-2">{t('livraison.id.notation.selectionnez_d_abord_une_note')}</p>
            )}
          </motion.div>

          <div className="h-6" />
        </form>
      </main>
    </div>
  );
}
