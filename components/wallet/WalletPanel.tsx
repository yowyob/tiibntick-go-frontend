'use client'

import { useT } from '@/context/I18nContext'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Loader2, Plus, RefreshCw, Wallet as WalletIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'
import { coreErrorMessage } from '@/services/deliveryLifecycle'
import {
  KernelWallet, RechargeOrder, RECHARGE_STATUS_LABEL, WalletTransaction,
  createMyWallet, getMyTransactions, getMyWallet, isTerminalOrder, listRechargeOrders, refreshRechargeOrder,
} from '@/services/walletService'
import { ReceiveCard } from './ReceiveCard'
import { RechargeForm } from './RechargeForm'
import { TransferForm } from './TransferForm'
import { WithdrawForm } from './WithdrawForm'
import { appLocale } from '@/lib/formatDate'

const fmt = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
/** Une recharge en attente est interrogée auprès de l'opérateur toutes les 6 s, pendant 5 minutes au plus. */
const POLL_MS = 6000
const POLL_MAX = 50

/** Portefeuille Kernel : solde, recharge, envoi, réception, retrait et historique. Même écran pour client et livreur. */
export function WalletPanel() {
  const tr = useT()
  const { toast } = useToast()
  const [wallet, setWallet] = useState<KernelWallet | null>(null)
  const [txs, setTxs] = useState<WalletTransaction[]>([])
  const [orders, setOrders] = useState<RechargeOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [forbidden, setForbidden] = useState(false)
  const [busy, setBusy] = useState(false)
  const polls = useRef(0)

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setForbidden(false)
    try {
      const w = await getMyWallet()
      setWallet(w)
      if (w) {
        const [t, o] = await Promise.all([getMyTransactions().catch(() => []), listRechargeOrders().catch(() => [])])
        setTxs(t)
        setOrders(o)
      }
    } catch (e: any) {
      if (e?.response?.status === 403) setForbidden(true)
      else if (!silent) toast({ title: tr('wallet.walletpanel.portefeuille_indisponible'), description: coreErrorMessage(e), variant: 'destructive' })
    } finally {
      if (!silent) setLoading(false)
    }
  }, [toast])

  useEffect(() => { load() }, [load])

  // Suivi automatique des recharges en attente : le solde se met à jour sans action de l'utilisateur.
  const pending = orders.filter((o) => !isTerminalOrder(o.status))
  const pendingKey = pending.map((o) => o.orderId).join(',')
  useEffect(() => {
    if (!pendingKey) { polls.current = 0; return }
    const timer = window.setInterval(async () => {
      if (++polls.current > POLL_MAX) { window.clearInterval(timer); return }
      const ids = pendingKey.split(',')
      const results = await Promise.all(ids.map((id) => refreshRechargeOrder(id).catch(() => null)))
      if (results.some((r) => r && isTerminalOrder(r.status))) {
        if (results.some((r) => r?.status === 'RECHARGED')) toast({ title: tr('wallet.walletpanel.recharge_confirmee'), description: tr('wallet.walletpanel.votre_solde_a_ete_mis') })
        await load(true)
      }
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [pendingKey, load, toast])

  const create = async () => {
    setBusy(true)
    try { await createMyWallet(); toast({ title: tr('wallet.walletpanel.portefeuille_cree') }); await load() }
    catch (e) { toast({ title: tr('wallet.walletpanel.creation_impossible'), description: coreErrorMessage(e), variant: 'destructive' }) }
    finally { setBusy(false) }
  }

  const afterMoneyMove = () => { polls.current = 0; load(true) }

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-accent-strong" /></div>

  if (forbidden) {
    return (
      <Card className="mx-auto max-w-xl"><CardContent className="space-y-3 py-10 text-center">
        <WalletIcon className="mx-auto h-10 w-10 text-faint" />
        <p className="font-semibold">{tr('wallet.walletpanel.acces_au_portefeuille_refuse')}</p>
        <p className="text-sm text-muted-foreground">
          {tr('wallet.walletpanel.votre_profil_n_a_pas')}
        </p>
        <Button variant="outline" onClick={() => load()}><RefreshCw className="mr-2 h-4 w-4" />{tr('expedition.routeexpedition.reessayer')}</Button>
      </CardContent></Card>
    )
  }

  if (!wallet) {
    return (
      <Card className="mx-auto max-w-xl"><CardContent className="space-y-4 py-10 text-center">
        <WalletIcon className="mx-auto h-10 w-10 text-accent-strong" />
        <p className="font-semibold">{tr('wallet.walletpanel.vous_n_avez_pas_encore')}</p>
        <p className="text-sm text-muted-foreground">{tr('wallet.walletpanel.il_sert_a_payer_vos')}</p>
        <Button className="bg-primary text-white hover:bg-primary/90" onClick={create} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Plus className="mr-2 h-4 w-4" />Créer mon portefeuille</>}
        </Button>
      </CardContent></Card>
    )
  }

  return (
    <div className="w-full space-y-6">
      <Card className="border-0 bg-primary text-white">
        <CardContent className="flex items-center justify-between p-6">
          <div>
            <p className="text-sm opacity-90">{tr('wallet.walletpanel.solde_disponible')}</p>
            <p className="font-serif text-[46px] font-normal leading-none tracking-[-0.02em] tnum">{fmt(wallet.balance)} <span className="text-lg font-semibold">FCFA</span></p>
            {pending.length > 0 && <p className="mt-1 text-xs opacity-90">{tr('wallet.walletpanel.recharge_s_en_cours_de', { length: pending.length })}</p>}
          </div>
          <Button variant="secondary" size="icon" onClick={() => load(true)} aria-label={tr('admin.actualiser')}><RefreshCw className="h-4 w-4" /></Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <Tabs defaultValue="recharge">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="recharge">{tr('billing.templatespanel.recharger')}</TabsTrigger>
              <TabsTrigger value="send">{tr('chat.negotiationchat.envoyer')}</TabsTrigger>
              <TabsTrigger value="receive">{tr('wallet.walletpanel.recevoir')}</TabsTrigger>
              <TabsTrigger value="withdraw">{tr('wallet.walletpanel.retirer')}</TabsTrigger>
            </TabsList>
            <TabsContent value="recharge" className="pt-4"><RechargeForm onStarted={afterMoneyMove} /></TabsContent>
            <TabsContent value="send" className="pt-4"><TransferForm balance={wallet.balance} onDone={afterMoneyMove} /></TabsContent>
            <TabsContent value="receive" className="pt-4"><ReceiveCard /></TabsContent>
            <TabsContent value="withdraw" className="pt-4"><WithdrawForm balance={wallet.balance} onDone={afterMoneyMove} /></TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {orders.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">{tr('wallet.walletpanel.recharges_recentes')}</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {orders.map((o) => (
              <div key={o.orderId} className="flex items-center justify-between text-sm">
                <span>{tr('freelancer.fcfa', { value: fmt(o.amount) })}{o.createdAt ? ` · ${new Date(o.createdAt).toLocaleDateString(appLocale())}` : ''}</span>
                <span className="flex items-center gap-2">
                  <Badge variant={o.status === 'RECHARGED' ? 'default' : 'outline'}>{RECHARGE_STATUS_LABEL[o.status] ?? o.status}</Badge>
                  {!isTerminalOrder(o.status) && o.redirectUrl && (
                    <Button size="sm" variant="outline" onClick={() => window.open(o.redirectUrl, '_blank', 'noopener')}>{tr('wallet.walletpanel.finaliser')}</Button>
                  )}
                  {!isTerminalOrder(o.status) && (
                    <Button size="sm" variant="ghost" aria-label={tr('admin.actualiser')} onClick={() => refreshRechargeOrder(o.orderId).then(() => load(true)).catch((e) => toast({ title: tr('wallet.walletpanel.actualisation_impossible'), description: coreErrorMessage(e), variant: 'destructive' }))}><RefreshCw className="h-3 w-3" /></Button>
                  )}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">{tr('user.historique')}</CardTitle></CardHeader>
        <CardContent>
          {txs.length === 0 ? <p className="text-sm text-muted-foreground">{tr('wallet.walletpanel.aucune_transaction_pour_le_moment')}</p> : (
            <div className="divide-y">
              {txs.map((t) => {
                const out = t.amount < 0 || /DEBIT|TRANSFER_OUT|WITHDRAW|PAY/i.test(t.type)
                return (
                  <div key={t.id} className="flex items-center justify-between py-2 text-sm">
                    <div className="flex items-center gap-2">
                      {out ? <ArrowUpRight className="h-4 w-4 text-red-500" /> : <ArrowDownLeft className="h-4 w-4 text-green-600" />}
                      <div><p className="font-medium">{t.description || t.type}</p>{t.createdAt && <p className="text-[10px] text-muted-foreground">{new Date(t.createdAt).toLocaleString(appLocale())}</p>}</div>
                    </div>
                    <span className={out ? 'font-semibold text-red-600' : 'font-semibold text-green-600'}>{out ? '-' : '+'}{fmt(Math.abs(t.amount))}</span>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
