'use client'
import { ThemeToggle } from '@/components/theme-toggle'

import { useState, useEffect, useEffect as useEffectProfil } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { useRouter, useSearchParams } from 'next/navigation'
import { SupportHub } from '@/components/support/SupportHub'
import { useToast } from '@/hooks/use-toast'
import { updateClient, checkEmail, deleteClient } from '@/services/clientService'
import dynamic from 'next/dynamic'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

const MapLeaflet = dynamic(() => import('@/components/MapLeaflet'), {
  ssr: false,
  loading: () => <div className="w-full h-64 bg-muted animate-pulse rounded-xl" />
});
import {
  MapPin,
  Clock,
  CheckCircle2,
  ArrowUpRight,
  Star,
  Menu,
  X,
  Package,
  ClipboardList,
  History,
  Truck,
  Bell,
  LayoutDashboard,
  MessageSquare,
  User,
  LogOut,
  DollarSign,
  MapIcon,
  Plus,
  UserCircle,
  Settings,
  Navigation,
  Send,
  FileText,
  Crown,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Edit,
  Trash2,
  AlertTriangle,
  Contact,
  ShieldAlert,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { withAuth } from '@/components/hoc/withAuth'
import { useAuth } from '@/context/AuthContext'
import { useCallback } from 'react'
import {
  getAnnouncementByClientId,
  deleteAnnouncement,
  publishAnnouncement,
  updateAnnouncement,
  getSubscriptions,
  assignDeliveryPerson,
  AnnouncementResponseDTO,
  SubscriptionResponseDTO
} from '@/services/announcementService'
import NegotiationChat from '@/components/chat/NegotiationChat'
import FloatingChatWidget from '@/components/chat/FloatingChatWidget'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { getRoute } from '@/services/routing'
import { motion, AnimatePresence } from 'framer-motion'
import {
  listContacts,
  createContact,
  deleteContact,
} from '@/services/contactsService'

// Deterministic number formatter
function fmt(n: number | undefined): string {
  if (n == null) return '0'
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0')
}

export function GoLanding() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, logout } = useAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('accueil')
  const supportPrefill = {
    missionId: searchParams.get('missionId') || undefined,
    trackingCode: searchParams.get('trackingCode') || undefined,
    action: (searchParams.get('action') as 'incident' | 'dispute' | null) || undefined,
    platform: (searchParams.get('platform') as 'GO' | 'FREELANCER' | null) || undefined,
    respondentId: searchParams.get('respondentId') || undefined,
  }

  useEffect(() => {
    if (searchParams.get('tab') === 'support') setActiveTab('support')
  }, [searchParams])

  // Contacts state
  const [savedContacts, setSavedContacts] = useState<
    { id: string; lastName: string; firstName: string; phone: string; email: string; isDefault: boolean }[]
  >([])
  const [contactsLoading, setContactsLoading] = useState(false)
  const [showAddContactDialog, setShowAddContactDialog] = useState(false)
  const [newContact, setNewContact] = useState({ lastName: '', firstName: '', phone: '', email: '' })

  const fetchContacts = useCallback(async () => {
    const userId = user?.clientId || user?.id
    if (!userId) return
    setContactsLoading(true)
    try {
      const list = await listContacts(userId)
      setSavedContacts(
        list.map((c, i) => ({
          id: c.id,
          firstName: c.firstName,
          lastName: c.lastName,
          phone: c.phone || '',
          email: c.email || '',
          isDefault: i === 0,
        })),
      )
    } catch {
      toast.error('Erreur lors du chargement des contacts')
    } finally {
      setContactsLoading(false)
    }
  }, [user?.clientId, user?.id])

  useEffect(() => {
    if (activeTab === 'contacts') fetchContacts()
  }, [activeTab, fetchContacts])
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<any>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [myAnnouncements, setMyAnnouncements] = useState<AnnouncementResponseDTO[]>([])
  const [route, setRoute] = useState<any>(null)

  // Réponses tab state
  const [responsesAnnouncements, setResponsesAnnouncements] = useState<AnnouncementResponseDTO[]>([])
  const [responsesLoading, setResponsesLoading] = useState(false)
  const [selectedResponseAnnouncement, setSelectedResponseAnnouncement] = useState<AnnouncementResponseDTO | null>(null)
  const [subscriptions, setSubscriptions] = useState<SubscriptionResponseDTO[]>([])
  const [subscriptionsLoading, setSubscriptionsLoading] = useState(false)
  const [subscriptionsDialogOpen, setSubscriptionsDialogOpen] = useState(false)
  const [assigningId, setAssigningId] = useState<string | null>(null)

  const fetchAnnouncements = useCallback(async () => {
    if (!user?.clientId) return
    setLoading(true)
    try {
      const data = await getAnnouncementByClientId(user.clientId)
      setMyAnnouncements(data)
    } catch (error) {
      toast.error('Erreur lors du chargement de vos missions')
    } finally {
      setLoading(false)
    }
  }, [user?.clientId])

  useEffect(() => {
    if (activeTab === 'missions' || activeTab === 'accueil') {
      fetchAnnouncements()
    }
    if (activeTab === 'reponses') {
      fetchResponsesAnnouncements()
    }
  }, [activeTab, fetchAnnouncements])

  const fetchResponsesAnnouncements = async () => {
    if (!user?.clientId) return
    setResponsesLoading(true)
    try {
      const data = await getAnnouncementByClientId(user.clientId)
      setResponsesAnnouncements(data)
    } catch (error) {
      toast.error('Erreur lors du chargement des missions')
    } finally {
      setResponsesLoading(false)
    }
  }

  const handleViewSubscriptions = async (announcement: AnnouncementResponseDTO) => {
    setSelectedResponseAnnouncement(announcement)
    setSubscriptionsDialogOpen(true)
    setSubscriptionsLoading(true)
    try {
      const subs = await getSubscriptions(announcement.id)
      setSubscriptions(subs)
    } catch (error) {
      toast.error('Erreur lors du chargement des souscriptions')
      setSubscriptions([])
    } finally {
      setSubscriptionsLoading(false)
    }
  }

  const handleAssignDeliveryPerson = async (deliveryPersonId: string, finalAmount?: number | null) => {
    if (!selectedResponseAnnouncement) return
    setAssigningId(deliveryPersonId)
    try {
      const isQuote =
        selectedResponseAnnouncement.pricingMode === 'QUOTE' ||
        selectedResponseAnnouncement.platform === 'FREELANCER'
      const updated = await assignDeliveryPerson(
        selectedResponseAnnouncement.id,
        deliveryPersonId,
        isQuote && finalAmount != null ? finalAmount : undefined,
        user?.clientId || user?.id,
      )
      setResponsesAnnouncements(prev =>
        prev.map(a => a.id === updated.id ? updated : a)
      )
      setMyAnnouncements(prev =>
        prev.map(a => a.id === updated.id ? updated : a)
      )
      setSelectedResponseAnnouncement(updated)
      setSubscriptionsDialogOpen(false)
      const otpHint = updated.confirmationCode ? ` — OTP pickup : ${updated.confirmationCode}` : ''
      const trackHint = updated.trackingCode ? ` — suivi ${updated.trackingCode}` : ''
      toast.success(
        isQuote
          ? `Offre acceptée à ${finalAmount?.toLocaleString() ?? updated.amount?.toLocaleString()} FCFA — livraison assignée${trackHint}${otpHint}`
          : `Livreur assigné avec succès${trackHint}${otpHint}`
      )
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Erreur lors de l'assignation du livreur")
    } finally {
      setAssigningId(null)
    }
  }

  useEffect(() => {
    const fetchRoute = async () => {
      if (
        selectedAnnouncement?.pickupAddress?.latitude &&
        selectedAnnouncement?.pickupAddress?.longitude &&
        selectedAnnouncement?.deliveryAddress?.latitude &&
        selectedAnnouncement?.deliveryAddress?.longitude
      ) {
        try {
          const routeData = await getRoute(
            selectedAnnouncement.pickupAddress.latitude,
            selectedAnnouncement.pickupAddress.longitude,
            selectedAnnouncement.deliveryAddress.latitude,
            selectedAnnouncement.deliveryAddress.longitude,
            selectedAnnouncement.transportMethod || 'driving'
          );
          setRoute(routeData);
        } catch (error) {
          console.error('Error fetching route:', error);
          setRoute(null);
        }
      } else {
        setRoute(null);
      }
    };
    fetchRoute();
  }, [selectedAnnouncement]);

  // Fonction pour publier une mission
  const handlePublishAnnouncement = async (id: string) => {
    try {
      await publishAnnouncement(id)
      toast.success('Mission publiée avec succès')
      fetchAnnouncements()
    } catch (error) {
      toast.error('Erreur lors de la publication')
    }
  }

  // State pour la boîte de dialogue de suppression
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [announcementToDelete, setAnnouncementToDelete] = useState<string | null>(null)

  // Fonction pour demander la suppression (ouvre la modale)
  const confirmDelete = (id: string) => {
    setAnnouncementToDelete(id)
    setDeleteDialogOpen(true)
  }

  // Fonction pour exécuter la suppression après confirmation
  const executeDelete = async () => {
    if (!announcementToDelete) return

    try {
      await deleteAnnouncement(announcementToDelete)
      toast.success('Mission supprimée avec succès')
      setMyAnnouncements((prev) => prev.filter((ann) => ann.id !== announcementToDelete))
    } catch (error) {
      toast.error('Erreur lors de la suppression')
    } finally {
      setDeleteDialogOpen(false)
      setAnnouncementToDelete(null)
    }
  }

  // Fonction pour mettre à jour une mission
  const handleUpdateAnnouncement = async (updatedFields: any) => {
    if (!selectedAnnouncement) return;
    try {
      const payload = {
        clientId: selectedAnnouncement.clientId,
        title: selectedAnnouncement.title,
        description: selectedAnnouncement.description,
        recipientFirstName: selectedAnnouncement.recipientFirstName,
        recipientLastName: selectedAnnouncement.recipientLastName,
        recipientEmail: selectedAnnouncement.recipientEmail,
        recipientPhone: selectedAnnouncement.recipientPhone,
        shipperFirstName: selectedAnnouncement.shipperFirstName,
        shipperLastName: selectedAnnouncement.shipperLastName,
        shipperEmail: selectedAnnouncement.shipperEmail,
        shipperPhone: selectedAnnouncement.shipperPhone,
        amount: updatedFields.amount ?? selectedAnnouncement.amount,
        signatureUrl: selectedAnnouncement.signatureUrl,
        paymentMethod: selectedAnnouncement.paymentMethod,
        transportMethod: selectedAnnouncement.transportMethod,
        distance: selectedAnnouncement.distance,
        duration: selectedAnnouncement.duration,
        pickupAddress: selectedAnnouncement.pickupAddress,
        deliveryAddress: selectedAnnouncement.deliveryAddress,
        packet: {
          ...selectedAnnouncement.packet,
          ...updatedFields.packet,
        },
      };
      const updated = await updateAnnouncement(selectedAnnouncement.id, payload);
      setMyAnnouncements((prev) =>
        prev.map((ann) => (ann.id === updated.id ? updated : ann))
      );
      setSelectedAnnouncement(updated);
      setIsEditing(false);
      toast.success('Mission mise à jour avec succès');
    } catch (error) {
      toast.error('Erreur lors de la mise à jour de la mission');
    }
  };



  // Client info from context
  const clientInfo = {
    firstName: user?.firstName || 'User',
    lastName: user?.lastName || '',
    rating: user?.rating || 4.6,
    totalOrders: user?.totalDeliveries || 0
  }

  // ── Profil state ──────────────────────────────────────────────────
  const { toast: toastUI } = useToast()
  const { login, refreshUser } = useAuth() as any
  const [profilHasMounted, setProfilHasMounted] = useState(false)
  const [profilIsEditing, setProfilIsEditing] = useState(false)
  const [profilShowDeleteDialog, setProfilShowDeleteDialog] = useState(false)
  const [profilShowPassword, setProfilShowPassword] = useState(false)
  const [profilIsLoading, setProfilIsLoading] = useState(false)
  const [clientData, setClientData] = useState({
    firstName: '', lastName: '', email: '', password: '',
    rating: 5.0, memberSince: new Date().toISOString()
  })
  const [editedData, setEditedData] = useState({
    firstName: '', lastName: '', email: '', password: ''
  })

  useEffectProfil(() => {
    setProfilHasMounted(true)
    if (typeof refreshUser === 'function') refreshUser()
  }, [])

  useEffectProfil(() => {
    if (user) {
      const d = {
        firstName: user.firstName || '', lastName: user.lastName || '',
        email: user.email || '', password: (user as any).password || '123atanga',
        rating: user.rating || 5.0,
        memberSince: (user as any).memberSince || new Date().toISOString()
      }
      setClientData(d)
      setEditedData({ firstName: d.firstName, lastName: d.lastName, email: d.email, password: d.password })
    }
  }, [user])

  const handleProfilSave = async () => {
    const missing: string[] = []
    if (!editedData.firstName) missing.push('Prénom')
    if (!editedData.lastName) missing.push('Nom')
    if (!editedData.email) missing.push('Email')
    if (!editedData.password) missing.push('Mot de passe')
    if (missing.length > 0) { toastUI({ title: 'Champs obligatoires', description: `Veuillez remplir : ${missing.join(', ')}.`, variant: 'destructive' }); return }
    setProfilIsLoading(true)
    try {
      if (editedData.email !== clientData.email) {
        const emailExists = await checkEmail(editedData.email)
        if (emailExists) { toastUI({ title: 'Email déjà utilisé', description: 'Cet email est déjà associé à un autre compte.', variant: 'destructive' }); setProfilIsLoading(false); return }
      }
      if (user?.clientId) {
        await updateClient(user.clientId, editedData)
        setClientData({ ...clientData, ...editedData })
        if (typeof login === 'function') login({ ...user, ...editedData })
        setProfilIsEditing(false)
        toastUI({ title: 'Succès ! ✅', description: 'Votre compte a été mis à jour avec succès.' })
      }
    } catch (error: any) {
      toastUI({ title: 'Échec de la mise à jour', description: error?.response?.data?.message || error?.message || 'Une erreur est survenue.', variant: 'destructive' })
    } finally { setProfilIsLoading(false) }
  }

  const handleProfilDelete = async () => {
    if (!user?.clientId) return
    setProfilIsLoading(true)
    try {
      await deleteClient(user.clientId)
      toastUI({ title: 'Compte supprimé ✅', description: 'Votre compte a été définitivement supprimé.' })
      logout()
    } catch (error: any) {
      toastUI({ title: 'Erreur', description: error?.response?.data?.message || error?.message || 'Une erreur est survenue.', variant: 'destructive' })
      setProfilIsLoading(false); setProfilShowDeleteDialog(false)
    }
  }

  const formatProfilDate = (dateString?: string) => {
    if (!profilHasMounted || !dateString) return '...'
    try { return new Date(dateString).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) } catch { return '...' }
  }

  const profilShowContent = profilHasMounted && user && clientData.email



  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header — always on top, full width */}
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 border-b border-border shadow-sm">
        <div className="max-w-full px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-amber-500 rounded-xl flex items-center justify-center shadow-lg">
                <Package className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-xl font-bold text-foreground">
                TiiB<span className="text-amber-500">n</span>Tick
              </h1>
            </div>



            <div className="hidden md:flex items-center gap-2">
              <ThemeToggle />
            </div>

            {/* Mobile Menu Hamburger */}
            <div className="md:hidden flex items-center gap-2">
              <ThemeToggle />
              <Button variant="ghost" size="icon" className="opacity-50 cursor-not-allowed" disabled>
                <Bell className="w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                size="icon-lg"
                className="border-border active:scale-95 transition-transform"
                aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              >
                {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* ── Mobile Drawer ── */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Overlay */}
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          {/* Drawer panel */}
          <div className="relative ml-auto w-[calc(100%-56px)] max-w-sm bg-card h-full overflow-y-auto shadow-2xl flex flex-col">
            {/* Drawer header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <span className="text-base font-semibold text-foreground">Menu</span>
              
                <button
                  className={cn(
                    'flex items-center gap-4 px-4 py-3 rounded-xl text-left transition-colors',
                    activeTab === 'support' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90'
                  )}
                  onClick={() => { setActiveTab('support'); setMobileMenuOpen(false); }}
                >
                  <ShieldAlert className="w-5 h-5 shrink-0" />
                  Support
                </button>
<button onClick={() => setMobileMenuOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-muted transition-colors">
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            {/* User profile card */}
            <div className="mx-4 mt-4 mb-2 flex items-center gap-3 p-3 bg-primary/10 rounded-xl border border-orange-100">
              <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-amber-500 rounded-full flex items-center justify-center shrink-0">
                <User className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-foreground truncate">{clientInfo.lastName} {clientInfo.firstName}</p>
                <div className="flex items-center gap-1">
                  <Star className="w-3 h-3 text-yellow-500 fill-current" />
                  <span className="text-xs text-muted-foreground">{clientInfo.rating}</span>
                </div>
              </div>
              <Badge className="bg-orange-100 text-orange-700 border-orange-200 text-[10px] shrink-0">Client</Badge>
            </div>

            {/* Navigation items */}
            <nav className="flex flex-col gap-0.5 px-3 py-2 flex-1">
              <Button
                variant="ghost"
                className={cn(
                  'w-full justify-start gap-3 rounded-lg py-3 h-auto',
                  activeTab === 'accueil' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90'
                )}
                onClick={() => { setActiveTab('accueil'); setMobileMenuOpen(false); }}
              >
                <LayoutDashboard className="w-5 h-5 shrink-0" />
                Dashboard
              </Button>

              <Button
                variant="ghost"
                className={cn(
                  'w-full justify-start gap-3 rounded-lg py-3 h-auto',
                  activeTab === 'missions' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90'
                )}
                onClick={() => { setActiveTab('missions'); setMobileMenuOpen(false); }}
              >
                <ClipboardList className="w-5 h-5 shrink-0" />
                Missions
              </Button>

              <Button
                variant="ghost"
                className={cn(
                  'w-full justify-start gap-3 rounded-lg py-3 h-auto',
                  activeTab === 'reponses' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90'
                )}
                onClick={() => { setActiveTab('reponses'); setMobileMenuOpen(false); }}
              >
                <MessageSquare className="w-5 h-5 shrink-0" />
                Réponses
              </Button>

              <Button
                variant="ghost"
                className={cn(
                  'w-full justify-start gap-3 rounded-lg py-3 h-auto',
                  activeTab === 'livraisons' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90'
                )}
                onClick={() => { setActiveTab('livraisons'); setMobileMenuOpen(false); }}
              >
                <Package className="w-5 h-5 shrink-0" />
                Livraisons
              </Button>

              <Button
                variant="ghost"
                className={cn(
                  'w-full justify-start gap-3 rounded-lg py-3 h-auto',
                  activeTab === 'historique' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90'
                )}
                onClick={() => { setActiveTab('historique'); setMobileMenuOpen(false); }}
              >
                <History className="w-5 h-5 shrink-0" />
                Historique
              </Button>

              <Button
                variant="ghost"
                className={cn(
                  'w-full justify-start gap-3 rounded-lg py-3 h-auto',
                  activeTab === 'contacts' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90'
                )}
                onClick={() => { setActiveTab('contacts'); setMobileMenuOpen(false); }}
              >
                <Contact className="w-5 h-5 shrink-0" />
                Contacts
              </Button>

              <div className="h-px bg-muted my-1 mx-2" />

              <Button
                variant="ghost"
                className={cn(
                  'w-full justify-start gap-3 rounded-lg py-3 h-auto',
                  activeTab === 'profil' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90'
                )}
                onClick={() => { setActiveTab('profil'); setMobileMenuOpen(false); }}
              >
                <UserCircle className="w-5 h-5 shrink-0" />
                Mon profil
              </Button>

              <Button
                variant="ghost"
                className="w-full justify-start gap-3 rounded-lg py-3 h-auto text-foreground/90"
                onClick={() => { setActiveTab('profil'); setMobileMenuOpen(false); }}
              >
                <Settings className="w-5 h-5 shrink-0" />
                Paramètres
              </Button>
            </nav>

            {/* Logout/Déconnexion footer in drawer */}
            <div className="px-3 py-4 border-t border-border">
              <button
                onClick={logout}
                className="flex items-center gap-4 px-4 py-3 rounded-xl text-red-600 hover:bg-red-50 transition-colors w-full text-left"
              >
                <LogOut className="w-5 h-5" />
                <span className="text-sm font-medium">Déconnexion</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Body: sidebar + main (desktop only) */}
      <div className="flex flex-1">

        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-60 shrink-0 sticky top-16 h-[calc(100vh-4rem)] bg-sidebar border-r border-sidebar-border overflow-y-auto">
          {/* User profile card */}
          <div className="flex items-center gap-3 px-4 py-4 border-b border-border">
            <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-amber-500 rounded-full flex items-center justify-center shrink-0">
              <User className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-foreground truncate">{clientInfo.lastName} {clientInfo.firstName}</p>
              <div className="flex items-center gap-1">
                <Star className="w-3 h-3 text-yellow-500 fill-current" />
                <span className="text-xs text-muted-foreground">{clientInfo.rating}</span>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex flex-col gap-1 p-3 flex-1">
            <Button
              variant="ghost"
              className={cn('w-full justify-start gap-3 rounded-lg', activeTab === 'accueil' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90')}
              onClick={() => setActiveTab('accueil')}
            >
              <LayoutDashboard className="w-5 h-5 shrink-0" />
              Dashboard
            </Button>

            <Button
              variant="ghost"
              className={cn('w-full justify-start gap-3 rounded-lg', activeTab === 'missions' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90')}
              onClick={() => setActiveTab('missions')}
            >
              <ClipboardList className="w-5 h-5 shrink-0" />
              Missions
            </Button>

            <Button
              variant="ghost"
              className={cn('w-full justify-start gap-3 rounded-lg', activeTab === 'reponses' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90')}
              onClick={() => setActiveTab('reponses')}
            >
              <MessageSquare className="w-5 h-5 shrink-0" />
              Réponses
            </Button>

            <Button
              variant="ghost"
              className={cn('w-full justify-start gap-3 rounded-lg', activeTab === 'livraisons' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90')}
              onClick={() => setActiveTab('livraisons')}
            >
              <Package className="w-5 h-5 shrink-0" />
              Livraisons
            </Button>

            <Button
              variant="ghost"
              className={cn('w-full justify-start gap-3 rounded-lg', activeTab === 'historique' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90')}
              onClick={() => setActiveTab('historique')}
            >
              <History className="w-5 h-5 shrink-0" />
              Historique
            </Button>

            <Button
              variant="ghost"
              className={cn('w-full justify-start gap-3 rounded-lg', activeTab === 'contacts' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90')}
              onClick={() => setActiveTab('contacts')}
            >
              <Contact className="w-5 h-5 shrink-0" />
              Contacts
            </Button>

            <div className="h-px bg-muted my-1" />

            
            <Button
              variant="ghost"
              className={cn('w-full justify-start gap-3 rounded-lg', activeTab === 'support' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90')}
              onClick={() => setActiveTab('support')}
            >
              <ShieldAlert className="w-5 h-5 shrink-0" />
              Support
            </Button>
<Button
              variant="ghost"
              className={cn('w-full justify-start gap-3 rounded-lg', activeTab === 'profil' ? 'bg-primary/10 text-orange-600 font-semibold' : 'text-foreground/90')}
              onClick={() => setActiveTab('profil')}
            >
              <UserCircle className="w-5 h-5 shrink-0" />
              Mon profil
            </Button>

            <Button
              variant="ghost"
              className="w-full justify-start gap-3 rounded-lg text-foreground/90"
              onClick={() => setActiveTab('profil')}
            >
              <Settings className="w-5 h-5 shrink-0" />
              Paramètres
            </Button>

            <div className="flex-1" />

            <div className="h-px bg-muted my-1" />

            <Button
              variant="ghost"
              className="w-full justify-start gap-3 rounded-lg text-red-600 hover:bg-red-50"
              onClick={logout}
            >
              <LogOut className="w-5 h-5 shrink-0" />
              Déconnexion
            </Button>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0 pb-24 md:pb-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
          {/* Missions Section */}
          {activeTab === 'missions' && (
            <section className="py-8 sm:py-12 bg-background min-h-[60vh]">
              <div className="max-w-7xl mx-auto">
                {loading ? (
                  <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="w-10 h-10 text-orange-500 animate-spin mb-4" />
                    <p className="text-muted-foreground">Chargement de vos missions...</p>
                  </div>
                ) : myAnnouncements.length > 0 ? (
                  <>
                    <div className="flex items-center justify-between mb-6">
                      <h2 className="text-2xl font-bold text-foreground">Mes Missions</h2>
                      <Button
                        className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-semibold"
                        onClick={() => router.push('/pre-expedition?next=/expedition/user')}
                      >
                        <Plus className="w-5 h-5 mr-2" />
                        Créer une mission
                      </Button>
                    </div>
                    <div className="grid lg:grid-cols-2 gap-4">
                      {myAnnouncements.map((announcement: AnnouncementResponseDTO) => (
                        <Card key={announcement.id} className="bg-card border border-border shadow-md hover:shadow-lg transition-shadow rounded-xl">
                          <CardHeader className="pb-3">
                            <div className="flex items-start justify-between">
                              <div className="space-y-1">
                                <CardTitle className="text-xs break-all pr-2">{announcement.id}</CardTitle>
                              </div>
                              <Badge variant={announcement.status === 'ASSIGNED' ? 'default' : announcement.status === 'PUBLISHED' ? "default" : "secondary"}
                                className={announcement.status === 'ASSIGNED' ? "bg-green-100 text-green-700 border-green-300" : announcement.status === 'PUBLISHED' ? "bg-green-100 text-green-700 border-green-300" : "bg-red-100 text-red-700 border-red-300"}
                              >
                                {announcement.status === 'ASSIGNED' ? (
                                  <><CheckCircle2 className="w-3 h-3 mr-1" /> Assignée</>
                                ) : announcement.status === 'PUBLISHED' ? "Publiée" : "Non publiée"}
                              </Badge>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            <div className="flex items-start gap-2">
                              <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                              <div className="space-y-2 flex-1">
                                <div className="flex items-center gap-2">
                                  <div className="w-2 h-2 bg-green-500 rounded-full" />
                                  <p className="text-sm text-foreground/90">
                                    <span className="font-medium">Retrait:</span> {announcement.pickupAddress?.street || announcement.pickupAddress?.description || announcement.pickupAddress?.district}, {announcement.pickupAddress?.city}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="w-2 h-2 bg-red-500 rounded-full" />
                                  <p className="text-sm text-foreground/90">
                                    <span className="font-medium">Livraison:</span> {announcement.deliveryAddress?.street || announcement.deliveryAddress?.description || announcement.deliveryAddress?.district}, {announcement.deliveryAddress?.city}
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between text-sm text-muted-foreground pt-2 border-t">
                              <div className="flex items-center gap-2">
                                <MapIcon className="w-4 h-4" />
                                <span>{announcement.distance ?? '--'} km</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <Clock className="w-4 h-4" />
                                <span>{announcement.duration ? Math.round(announcement.duration) : '--'} min</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <DollarSign className="w-4 h-4 text-green-600" />
                                <span className="font-semibold text-green-600">{announcement.amount?.toLocaleString() || 0} FCFA</span>
                              </div>
                            </div>

                            <div className="flex gap-2 pt-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-1 border-orange-500 text-orange-600 hover:bg-primary/10 hover:text-orange-700"
                                onClick={() => { setSelectedAnnouncement(announcement); setDetailsOpen(true) }}
                              >
                                Voir Détails
                              </Button>
                              {announcement.status !== 'ASSIGNED' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="flex-1 border-red-500 text-red-600 hover:bg-red-50"
                                  onClick={() => confirmDelete(announcement.id)}
                                >
                                  Supprimer
                                </Button>
                              )}
                              {announcement.status !== 'PUBLISHED' && announcement.status !== 'ASSIGNED' && (
                                <Button
                                  size="sm"
                                  className="flex-1 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600"
                                  onClick={() => handlePublishAnnouncement(announcement.id)}
                                >
                                  Publier
                                </Button>
                              )}
                            </div>

                            {/* Show assigned delivery person info */}
                            {announcement.status === 'ASSIGNED' && announcement.assignedDeliveryPersonFirstName && (
                              <div className="mt-3 p-3 bg-green-50 rounded-lg border border-green-200">
                                <div className="flex items-center gap-2 mb-1">
                                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                                  <span className="text-sm font-semibold text-green-700">Livreur assigné</span>
                                </div>
                                <p className="text-sm text-foreground/90">
                                  {announcement.assignedDeliveryPersonFirstName} {announcement.assignedDeliveryPersonLastName}
                                </p>
                                <p className="text-xs text-muted-foreground">{announcement.assignedDeliveryPersonPhone}</p>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center py-20 bg-muted rounded-2xl border-2 border-dashed border-border">
                    <div className="w-20 h-20 bg-muted rounded-full flex items-center justify-center mb-6">
                      <Package className="w-10 h-10 text-muted-foreground" />
                    </div>
                    <h3 className="text-xl font-bold text-foreground mb-2">Aucune mission disponible</h3>
                    <p className="text-muted-foreground text-center max-w-sm mb-8">
                      Vous n'avez pas encore publié de mission. Commencez dès maintenant pour trouver un livreur !
                    </p>
                    <Button
                      className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold h-12 px-8 shadow-lg shadow-orange-500/20"
                      onClick={() => router.push('/pre-expedition?next=/expedition/user')}
                    >
                      <Plus className="w-5 h-5 mr-2" />
                      Créer ma première mission
                    </Button>
                  </div>
                )}

                <Dialog open={detailsOpen} onOpenChange={(o) => { setDetailsOpen(o); if (!o) { setSelectedAnnouncement(null); setIsEditing(false); } }}>
                  <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader className="border-b pb-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 bg-orange-100 dark:bg-orange-900/30 rounded-xl flex items-center justify-center">
                            <Package className="w-6 h-6 text-orange-600 dark:text-orange-400" />
                          </div>
                          <div>
                            <DialogTitle className="text-xl">Détails de la mission</DialogTitle>
                            <DialogDescription className="font-mono text-xs text-orange-600 break-all">{selectedAnnouncement?.id}</DialogDescription>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant={isEditing ? "default" : "outline"}
                            size="sm"
                            onClick={() => {
                              if (isEditing) {
                                const designation = (document.getElementById('edit-designation') as HTMLInputElement)?.value;
                                const description = (document.getElementById('edit-description') as HTMLTextAreaElement)?.value;
                                const amountStr = (document.getElementById('edit-amount') as HTMLInputElement)?.value;
                                const amount = amountStr ? parseFloat(amountStr) : selectedAnnouncement.amount;
                                handleUpdateAnnouncement({
                                  amount,
                                  packet: {
                                    designation: designation || selectedAnnouncement.packet.designation,
                                    description: description || selectedAnnouncement.packet.description
                                  }
                                });
                              } else {
                                setIsEditing(true);
                              }
                            }}
                            className={isEditing ? "bg-green-600 hover:bg-green-700 text-white" : "border-orange-500 text-orange-600 hover:bg-primary/10"}
                          >
                            {isEditing ? "Enregistrer" : "Modifier"}
                          </Button>
                        </div>
                      </div>
                    </DialogHeader>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 py-6">
                      {/* Colonne Gauche : Infos Trajet & Carte */}
                      <div className="space-y-6">
                        <div className="bg-muted p-4 rounded-xl space-y-4">
                          <div className="flex items-start gap-3">
                            <div className="w-2 h-2 bg-green-500 rounded-full mt-2" />
                            <div>
                              <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Point de Retrait (Expéditeur)</p>
                              <p className="font-semibold text-foreground">
                                {selectedAnnouncement?.shipperFirstName} {selectedAnnouncement?.shipperLastName}
                              </p>
                              <p className="text-sm text-muted-foreground font-medium">{selectedAnnouncement?.shipperPhone?.replace(/^\+237/, '') || 'N/A'}</p>
                              <p className="text-sm text-muted-foreground">
                                {selectedAnnouncement?.pickupAddress?.street || selectedAnnouncement?.pickupAddress?.description || selectedAnnouncement?.pickupAddress?.district}, {selectedAnnouncement?.pickupAddress?.city}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-start gap-3">
                            <div className="w-2 h-2 bg-red-500 rounded-full mt-2" />
                            <div>
                              <p className="text-xs text-muted-foreground uppercase font-bold tracking-wider">Point de Livraison (Destinataire)</p>
                              <p className="font-semibold text-foreground">{selectedAnnouncement?.recipientLastName} {selectedAnnouncement?.recipientFirstName}</p>
                              <p className="text-sm text-muted-foreground font-medium">{selectedAnnouncement?.recipientPhone?.replace(/^\+237/, '') || 'N/A'}</p>
                              <p className="text-sm text-muted-foreground">
                                {selectedAnnouncement?.deliveryAddress?.street || selectedAnnouncement?.deliveryAddress?.description || selectedAnnouncement?.deliveryAddress?.district}, {selectedAnnouncement?.deliveryAddress?.city}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="rounded-2xl overflow-hidden border border-border shadow-sm h-64 relative z-0">
                          {selectedAnnouncement && selectedAnnouncement.pickupAddress?.latitude && selectedAnnouncement.pickupAddress?.longitude && selectedAnnouncement.deliveryAddress?.latitude && selectedAnnouncement.deliveryAddress?.longitude ? (
                            <MapLeaflet
                              center={[
                                (selectedAnnouncement.pickupAddress.latitude + selectedAnnouncement.deliveryAddress.latitude) / 2,
                                (selectedAnnouncement.pickupAddress.longitude + selectedAnnouncement.deliveryAddress.longitude) / 2
                              ]}
                              zoom={10}
                              markers={[
                                { position: [selectedAnnouncement.pickupAddress.latitude, selectedAnnouncement.pickupAddress.longitude], label: "Retrait", color: "#f97316" },
                                { position: [selectedAnnouncement.deliveryAddress.latitude, selectedAnnouncement.deliveryAddress.longitude], label: "Livraison", color: "#10b981" }
                              ]}
                              route={route}
                            />
                          ) : (
                            <div className="w-full h-full bg-muted flex flex-col items-center justify-center text-muted-foreground gap-2">
                              <MapIcon className="w-8 h-8 opacity-20" />
                              <p className="text-xs">Carte non disponible</p>
                            </div>
                          )}
                        </div>

                        <div className="flex justify-between items-center p-4 bg-primary/10 dark:bg-orange-900/20 rounded-xl border border-orange-100">
                          <div className="flex items-center gap-2">
                            <MapIcon className="w-5 h-5 text-orange-600" />
                            <span className="font-bold text-foreground">{selectedAnnouncement?.distance ?? '--'} km</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Clock className="w-5 h-5 text-orange-600" />
                            <span className="font-bold text-foreground">{selectedAnnouncement?.duration ? Math.round(selectedAnnouncement.duration) : '--'} min</span>
                          </div>
                          {isEditing ? (
                            <div className="flex items-center gap-1">
                              <Input id="edit-amount" type="number" defaultValue={selectedAnnouncement?.amount} className="h-9 w-28 text-sm font-bold text-orange-600 border-orange-200 focus:border-orange-500" />
                              <span className="text-sm font-bold text-orange-600">FCFA</span>
                            </div>
                          ) : (
                            <div className="text-lg font-black text-orange-600">
                              {selectedAnnouncement?.amount?.toLocaleString() || 0} FCFA
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Colonne Droite : Infos Colis & Logistique */}
                      <div className="space-y-6">
                        <div>
                          <h4 className="text-sm font-bold text-foreground uppercase tracking-wider mb-3 border-b pb-1">Détails du Colis</h4>

                          {/* Photo du Colis */}
                          <div className="mb-6">
                            <div className="aspect-video rounded-xl overflow-hidden border border-border bg-muted flex items-center justify-center relative group">
                              {selectedAnnouncement?.packet?.photoPacket ? (
                                <img
                                  src={selectedAnnouncement.packet.photoPacket}
                                  alt="Colis"
                                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                                  <Package className="w-10 h-10 opacity-20" />
                                  <p className="text-xs">Aucune photo disponible</p>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-y-4 gap-x-4">
                            <div>
                              <p className="text-xs text-muted-foreground mb-1">Désignation</p>
                              {isEditing ? (
                                <Input id="edit-designation" defaultValue={selectedAnnouncement?.packet?.designation} className="h-9 text-sm border-orange-200 focus:border-orange-500" />
                              ) : (
                                <p className="font-semibold text-foreground">{selectedAnnouncement?.packet?.designation}</p>
                              )}
                            </div>
                            <div>
                              <p className="text-xs text-muted-foreground mb-1">Type de colis</p>
                              <p className="font-semibold text-foreground">{selectedAnnouncement?.packet?.description?.substring(0, 20)}...</p>
                            </div>
                            <div className="col-span-2">
                              <p className="text-xs text-muted-foreground mb-1">Description</p>
                              {isEditing ? (
                                <textarea id="edit-description" className="w-full text-sm border border-orange-200 rounded-md p-2 h-24 bg-card focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-all outline-none" defaultValue={selectedAnnouncement?.packet?.description} />
                              ) : (
                                <p className="text-sm text-muted-foreground leading-relaxed">{selectedAnnouncement?.packet?.description || 'Aucune description fournie'}</p>
                              )}
                            </div>
                            <div>
                              <p className="text-xs text-muted-foreground mb-1">Poids approx.</p>
                              <p className="font-semibold text-foreground">3.5 kg</p>
                            </div>
                            <div>
                              <p className="text-xs text-muted-foreground mb-1">Dimensions (Lxlxh)</p>
                              <p className="font-semibold text-foreground">
                                {selectedAnnouncement?.packet?.length}x{selectedAnnouncement?.packet?.width}x{selectedAnnouncement?.packet?.thickness} cm
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="bg-primary/10 dark:bg-orange-900/20 p-4 rounded-xl space-y-4 border border-orange-100">
                          <p className="text-sm font-bold text-orange-800 dark:text-orange-300 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4" />
                            Options & Sécurité
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <Badge variant="outline" className={selectedAnnouncement?.packet?.fragile ? "border-red-500 text-red-600 bg-red-50 font-semibold" : "opacity-30 border-border text-muted-foreground"}>Fragile</Badge>
                            <Badge variant="outline" className={selectedAnnouncement?.packet?.isPerishable ? "border-orange-500 text-orange-600 bg-primary/10 font-semibold" : "opacity-30 border-border text-muted-foreground"}>Périssable</Badge>
                            <Badge variant="outline" className={selectedAnnouncement?.isInsured ? "border-green-500 text-green-600 bg-green-50 font-semibold" : "opacity-30 border-border text-muted-foreground"}>
                              Assuré ({selectedAnnouncement?.declaredValue || 0} FCFA)
                            </Badge>
                          </div>
                          {/* Transport and urgence sections removed as not relevant */}
                        </div>
                      </div>
                    </div>
                  
                    <DialogFooter className="gap-2 border-t pt-4 flex-col sm:flex-row">
                      <Button
                        className="flex-1 bg-gradient-to-r from-orange-500 to-amber-500 text-white"
                        onClick={() => {
                          setDetailsOpen(false)
                          setActiveTab('support')
                          if (typeof window !== 'undefined') {
                            const url = new URL(window.location.href)
                            url.searchParams.set('tab', 'support')
                            url.searchParams.set('action', 'dispute')
                            url.searchParams.set('missionId', selectedAnnouncement?.id || '')
                            url.searchParams.set('respondentId', selectedAnnouncement?.assignedDeliveryPersonId || '')
                            url.searchParams.set('platform', selectedAnnouncement?.platform || 'FREELANCER')
                            router.replace(url.pathname + '?' + url.searchParams.toString())
                          }
                        }}
                      >
                        <ShieldAlert className="w-4 h-4 mr-2" /> Ouvrir un litige
                      </Button>
                    </DialogFooter>
</DialogContent>
                </Dialog>

                <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Êtes-vous absolument sûr ?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Cette action est irréversible. Elle supprimera définitivement votre mission
                        ainsi que toutes les photos et données associées de nos serveurs.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Annuler</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={executeDelete}
                        className="bg-red-600 hover:bg-red-700 text-white focus:ring-red-600"
                      >
                        Supprimer définitivement
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </section>
          )}

          {/* Réponses Tab */}
          {activeTab === 'reponses' && (
            <section className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-foreground">Réponses aux missions</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Go : choisissez parmi les livreurs partants · Freelancer : comparez les offres de prix
                  </p>
                </div>
              </div>

              {responsesLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                </div>
              ) : responsesAnnouncements.length === 0 ? (
                <Card className="py-16">
                  <CardContent className="flex flex-col items-center justify-center text-center">
                    <MessageSquare className="w-12 h-12 text-gray-300 mb-4" />
                    <h3 className="text-lg font-semibold text-foreground/90 mb-2">Aucune mission</h3>
                    <p className="text-sm text-muted-foreground">Créez une mission pour recevoir des réponses de livreurs</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4">
                  {responsesAnnouncements
                    .filter(a => a.status === 'PUBLISHED' || a.status === 'ASSIGNED')
                    .map((announcement) => (
                      <Card key={announcement.id} className="border border-border shadow-sm hover:shadow-md transition-shadow">
                        <CardContent className="p-4 sm:p-5">
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-2">
                                <h3 className="font-semibold text-foreground truncate">{announcement.title}</h3>
                                <Badge className={
                                  announcement.platform === 'FREELANCER' || announcement.pricingMode === 'QUOTE'
                                    ? 'bg-violet-100 text-violet-700 border-violet-200'
                                    : 'bg-sky-100 text-sky-700 border-sky-200'
                                }>
                                  {announcement.platform === 'FREELANCER' || announcement.pricingMode === 'QUOTE'
                                    ? 'Freelancer · Devis'
                                    : 'Go · Prix fixe'}
                                </Badge>
                                {announcement.status === 'ASSIGNED' ? (
                                  <Badge className="bg-green-100 text-green-700 border-green-200">
                                    <CheckCircle2 className="w-3 h-3 mr-1" />
                                    Assigné
                                  </Badge>
                                ) : (
                                  <Badge className="bg-blue-100 text-blue-700 border-blue-200">
                                    Publiée
                                  </Badge>
                                )}
                              </div>
                              {announcement.description && (
                                <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{announcement.description}</p>
                              )}
                              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                                <div className="flex items-center gap-1">
                                  <MapPin className="w-4 h-4 text-orange-500" />
                                  <span className="truncate max-w-[180px] sm:max-w-[250px]">
                                    {announcement.pickupAddress?.city || 'N/A'} → {announcement.deliveryAddress?.city || 'N/A'}
                                  </span>
                                </div>
                                {announcement.amount != null && announcement.amount > 0 ? (
                                  <div className="flex items-center gap-1">
                                    <DollarSign className="w-4 h-4 text-green-500" />
                                    <span className="font-semibold text-green-600">{announcement.amount.toLocaleString()} FCFA</span>
                                  </div>
                                ) : (
                                  <span className="text-xs font-medium text-violet-600">En attente d&apos;offres</span>
                                )}
                              </div>

                              {/* Show assigned delivery person details */}
                              {announcement.status === 'ASSIGNED' && announcement.assignedDeliveryPersonFirstName && (
                                <div className="mt-3 p-3 bg-green-50 rounded-lg border border-green-200">
                                  <div className="flex items-center gap-2 mb-2">
                                    <div className="w-8 h-8 bg-gradient-to-br from-green-500 to-emerald-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                                      {announcement.assignedDeliveryPersonFirstName?.charAt(0)}{announcement.assignedDeliveryPersonLastName?.charAt(0)}
                                    </div>
                                    <div>
                                      <p className="text-sm font-semibold text-green-800">
                                        {announcement.assignedDeliveryPersonFirstName} {announcement.assignedDeliveryPersonLastName}
                                      </p>
                                      <p className="text-xs text-green-600">{announcement.assignedDeliveryPersonPhone}</p>
                                    </div>
                                  </div>
                                  <p className="text-xs text-muted-foreground">{announcement.assignedDeliveryPersonEmail}</p>
                                </div>
                              )}
                            </div>
                            <div className="flex-shrink-0 self-start">
                              {announcement.status === 'ASSIGNED' ? (
                                <div className="px-3 py-2 bg-green-50 rounded-lg text-sm font-medium text-green-700 whitespace-nowrap">
                                  ✓ Livreur assigné
                                </div>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="border-orange-500 text-orange-600 hover:bg-primary/10 hover:text-orange-700 w-full sm:w-auto"
                                  onClick={() => handleViewSubscriptions(announcement)}
                                >
                                  <MessageSquare className="w-4 h-4 mr-2" />
                                  Voir les réponses
                                </Button>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                </div>
              )}

              {/* Subscriptions Dialog */}
              <Dialog open={subscriptionsDialogOpen} onOpenChange={setSubscriptionsDialogOpen}>
                <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader className="border-b pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center">
                        <MessageSquare className="w-5 h-5 text-orange-600" />
                      </div>
                      <div>
                        <DialogTitle className="text-lg">Livreurs intéressés</DialogTitle>
                        <DialogDescription className="text-sm text-muted-foreground">
                          {selectedResponseAnnouncement?.title}
                        </DialogDescription>
                      </div>
                    </div>
                  </DialogHeader>

                  <div className="py-4 space-y-3">
                    {subscriptionsLoading ? (
                      <div className="flex items-center justify-center py-12">
                        <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
                      </div>
                    ) : subscriptions.length === 0 ? (
                      <div className="text-center py-12">
                        <User className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                        <p className="text-sm text-muted-foreground">
                          {selectedResponseAnnouncement?.pricingMode === 'QUOTE' || selectedResponseAnnouncement?.platform === 'FREELANCER'
                            ? 'Aucune offre de prix pour le moment'
                            : "Aucun livreur n'a encore indiqué être partant"}
                        </p>
                      </div>
                    ) : (
                      (() => {
                        const isQuote =
                          selectedResponseAnnouncement?.pricingMode === 'QUOTE' ||
                          selectedResponseAnnouncement?.platform === 'FREELANCER'
                        return subscriptions.map((sub) => (
                        <div
                          key={sub.subscriptionId}
                          className="p-4 bg-muted rounded-xl border border-border hover:border-orange-200 transition-colors space-y-3"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                              <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-amber-500 rounded-full flex items-center justify-center text-white font-bold">
                                {sub.firstName?.charAt(0)}{sub.lastName?.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-foreground">{sub.lastName} {sub.firstName}</p>
                                <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground mt-1">
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3" />
                                    {sub.phone}
                                  </span>
                                  {sub.rating != null && (
                                    <span className="flex items-center gap-1">
                                      <Star className="w-3 h-3 text-yellow-500 fill-current" />
                                      {sub.rating.toFixed(1)}
                                    </span>
                                  )}
                                  {sub.totalDeliveries != null && (
                                    <span className="text-xs">{sub.totalDeliveries} livraisons</span>
                                  )}
                                </div>
                                {isQuote && sub.proposedAmount != null && (
                                  <p className="text-sm font-bold text-green-600 mt-1">
                                    Offre : {sub.proposedAmount.toLocaleString()} FCFA
                                    {sub.finalAmount != null && sub.finalAmount !== sub.proposedAmount && (
                                      <span className="text-orange-600 ml-2">
                                        (négocié : {sub.finalAmount.toLocaleString()} FCFA)
                                      </span>
                                    )}
                                  </p>
                                )}
                                {sub.message && (
                                  <p className="text-xs text-muted-foreground mt-1 italic">&quot;{sub.message}&quot;</p>
                                )}
                              </div>
                            </div>
                            {selectedResponseAnnouncement?.status !== 'ASSIGNED' && (
                              <Button
                                size="sm"
                                disabled={assigningId === sub.deliveryPersonId}
                                className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-md"
                                onClick={() => handleAssignDeliveryPerson(
                                  sub.deliveryPersonId,
                                  sub.finalAmount ?? sub.proposedAmount
                                )}
                              >
                                {assigningId === sub.deliveryPersonId ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : isQuote ? (
                                  'Accepter l\'offre'
                                ) : (
                                  'Assigner'
                                )}
                              </Button>
                            )}
                          </div>
                          {isQuote && user?.id && selectedResponseAnnouncement?.status !== 'ASSIGNED' && (
                            <NegotiationChat
                              announcementId={selectedResponseAnnouncement.id}
                              currentUserId={user.id}
                              currentUserType={user.userType}
                              deliveryPersonId={sub.deliveryPersonId}
                              peerName={`${sub.firstName} ${sub.lastName}`}
                            />
                          )}
                        </div>
                        ))
                      })()
                    )}
                  </div>
                </DialogContent>
              </Dialog>
            </section>
          )}

          {activeTab === 'accueil' && (
            <div className="max-w-7xl mx-auto space-y-6">
              {/* Welcome Section */}
              <div className="mb-2">
                <h2 className="text-2xl md:text-3xl font-bold">
                  Bienvenue, <span className="text-orange-600">{clientInfo.lastName} {clientInfo.firstName}</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-1">Voici un aperçu de votre activité</p>
                <Button
                  className="mt-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white"
                  size="sm"
                  onClick={() => {
                    if (user?.deliveryPersonId) {
                      router.push('/freelancer')
                    } else {
                      setActiveTab('augmenter')
                    }
                  }}
                >
                  <ArrowUpRight className="w-4 h-4 mr-2" />
                  {user?.deliveryPersonId ? 'Basculer sur votre profil' : 'Augmenter votre profil'}
                </Button>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                <Card className="hover:shadow-md transition-shadow flex flex-col">
                  <CardHeader className="pb-3 px-4 py-3">
                    <CardDescription className="text-[10px] md:text-xs text-black">Total</CardDescription>
                    <CardTitle className="text-xl md:text-2xl text-orange-600">{loading ? '…' : myAnnouncements.length}</CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 mt-auto">
                    <div className="flex items-center text-xs text-muted-foreground">
                      <ClipboardList className="w-3 h-3 mr-1" />
                      Mes missions
                    </div>
                  </CardContent>
                </Card>

                <Card className="hover:shadow-md transition-shadow flex flex-col">
                  <CardHeader className="pb-3 px-4 py-3">
                    <CardDescription className="text-[10px] md:text-xs text-black">En attente</CardDescription>
                    <CardTitle className="text-xl md:text-2xl text-amber-600">{loading ? '…' : myAnnouncements.filter(a => a.status === 'PUBLISHED').length}</CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 mt-auto">
                    <div className="flex items-center text-xs text-muted-foreground">
                      <Clock className="w-3 h-3 mr-1" />
                      Sans réponse
                    </div>
                  </CardContent>
                </Card>

                <Card className="hover:shadow-md transition-shadow flex flex-col">
                  <CardHeader className="pb-3 px-4 py-3">
                    <CardDescription className="text-[10px] md:text-xs text-black">En cours</CardDescription>
                    <CardTitle className="text-xl md:text-2xl text-green-600">{loading ? '…' : myAnnouncements.filter(a => a.status === 'ASSIGNED' || a.status === 'IN_PROGRESS').length}</CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 mt-auto">
                    <div className="flex items-center text-xs text-muted-foreground">
                      <Truck className="w-3 h-3 mr-1" />
                      Livraisons actives
                    </div>
                  </CardContent>
                </Card>

                <Card className="hover:shadow-md transition-shadow flex flex-col">
                  <CardHeader className="pb-3 px-4 py-3">
                    <CardDescription className="text-[10px] md:text-xs text-black">Terminées</CardDescription>
                    <CardTitle className="text-xl md:text-2xl text-muted-foreground">{loading ? '…' : myAnnouncements.filter(a => a.status === 'DELIVERED' || a.status === 'COMPLETED').length}</CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 mt-auto">
                    <div className="flex items-center text-xs text-muted-foreground">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Livraisons faites
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Quick Actions */}
              <div>
                <h3 className="text-base font-semibold text-foreground mb-3">Accès rapides</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
                  <Card className="cursor-pointer hover:shadow-md transition-shadow group" onClick={() => {
                    try {
                      const expeditionPrefill = {
                        currentStep: 1,
                        senderData: { senderName: `${clientInfo.lastName} ${clientInfo.firstName}`, senderPhone: '', senderEmail: '', senderCountry: 'cameroun', senderRegion: 'centre', senderCity: 'Yaoundé', senderAddress: '', senderLieuDit: '' },
                        recipientData: { recipientName: '', recipientPhone: '', recipientEmail: '', recipientCountry: 'cameroun', recipientRegion: 'centre', recipientCity: 'Yaoundé', recipientAddress: '', recipientLieuDit: '' },
                        packageData: { photo: null, designation: '', description: '', weight: '', length: '', width: '', height: '', isFragile: false, isPerishable: false, isLiquid: false, isInsured: false, declaredValue: '', transportMethod: '', logistics: 'standard', pickup: false, delivery: false },
                        routeData: { departurePointId: null, arrivalPointId: null, departurePointName: '', arrivalPointName: '', distanceKm: 0 },
                        signatureData: { signatureUrl: null },
                        pricing: { basePrice: 0, travelPrice: 0, operatorFee: 0, totalPrice: 0 }
                      };
                      localStorage.setItem('expedition_form_in_progress', JSON.stringify(expeditionPrefill));
                    } catch (e) { console.error('Erreur préfill', e); }
                    router.push('/pre-expedition?next=/expedition/user');
                  }}>
                    <CardContent className="p-4 flex flex-col items-center text-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary/15 transition-colors">
                        <Send className="w-5 h-5 text-orange-600" />
                      </div>
                      <span className="text-sm font-medium text-foreground">Nouvelle mission</span>
                    </CardContent>
                  </Card>

                  <Card className="cursor-pointer hover:shadow-md transition-shadow group" onClick={() => setActiveTab('missions')}>
                    <CardContent className="p-4 flex flex-col items-center text-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                        <FileText className="w-5 h-5 text-blue-600" />
                      </div>
                      <span className="text-sm font-medium text-foreground">Mes missions</span>
                    </CardContent>
                  </Card>

                  <Card className="cursor-pointer hover:shadow-md transition-shadow group" onClick={() => setActiveTab('reponses')}>
                    <CardContent className="p-4 flex flex-col items-center text-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center group-hover:bg-green-100 transition-colors">
                        <MessageSquare className="w-5 h-5 text-green-600" />
                      </div>
                      <span className="text-sm font-medium text-foreground">Réponses</span>
                    </CardContent>
                  </Card>

                  <Card className="cursor-pointer hover:shadow-md transition-shadow group" onClick={() => setActiveTab('livraisons')}>
                    <CardContent className="p-4 flex flex-col items-center text-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center group-hover:bg-amber-100 transition-colors">
                        <Truck className="w-5 h-5 text-amber-600" />
                      </div>
                      <span className="text-sm font-medium text-foreground">Livraisons</span>
                    </CardContent>
                  </Card>

                  <Card className="cursor-pointer hover:shadow-md transition-shadow group" onClick={() => setActiveTab('profil')}>
                    <CardContent className="p-4 flex flex-col items-center text-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center group-hover:bg-purple-100 transition-colors">
                        <UserCircle className="w-5 h-5 text-purple-600" />
                      </div>
                      <span className="text-sm font-medium text-foreground">Profil</span>
                    </CardContent>
                  </Card>

                  <Card className="cursor-pointer hover:shadow-md transition-shadow group" onClick={() => setActiveTab('contacts')}>
                    <CardContent className="p-4 flex flex-col items-center text-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center group-hover:bg-teal-100 transition-colors">
                        <Contact className="w-5 h-5 text-teal-600" />
                      </div>
                      <span className="text-sm font-medium text-foreground">Contacts</span>
                    </CardContent>
                  </Card>
                </div>
              </div>

              {/* Recent Missions Preview */}
              <Card>
                <CardHeader className="flex items-center justify-between">
                  <CardTitle className="text-lg">Missions récentes</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setActiveTab('missions')}
                    className="text-orange-600 hover:text-orange-700"
                  >
                    Voir tout
                  </Button>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {loading ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
                      </div>
                    ) : myAnnouncements.length === 0 ? (
                      <div className="text-center py-8">
                        <Package className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                        <p className="text-sm text-muted-foreground">Aucune mission</p>
                        <p className="text-xs text-muted-foreground mt-1">Créez votre première mission pour commencer</p>
                      </div>
                    ) : (
                      myAnnouncements.slice(0, 3).map((announcement) => (
                        <div key={announcement.id} className="p-3 bg-muted rounded-lg border hover:bg-muted transition-colors cursor-pointer" onClick={() => { setSelectedAnnouncement(announcement); setDetailsOpen(true) }}>
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <span className="text-sm font-semibold text-foreground">{announcement.title}</span>
                                <Badge variant="outline" className={
                                  announcement.status === 'PUBLISHED' ? 'bg-blue-100 text-blue-700 border-blue-300' :
                                    announcement.status === 'ASSIGNED' || announcement.status === 'IN_PROGRESS' ? 'bg-green-100 text-green-700 border-green-300' :
                                      announcement.status === 'DELIVERED' || announcement.status === 'COMPLETED' ? 'bg-muted text-foreground/90 border-border' :
                                        'bg-amber-100 text-amber-700 border-amber-300'
                                }>
                                  {announcement.status === 'PUBLISHED' ? 'Publiée' :
                                    announcement.status === 'ASSIGNED' ? 'Assignée' :
                                      announcement.status === 'IN_PROGRESS' ? 'En cours' :
                                        announcement.status === 'DELIVERED' || announcement.status === 'COMPLETED' ? 'Livrée' :
                                          announcement.status}
                                </Badge>
                              </div>
                              <div className="flex items-start gap-2">
                                <Navigation className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                                <div className="space-y-1 flex-1">
                                  <p className="text-xs text-foreground/90">
                                    <span className="font-medium">De:</span> {announcement.pickupAddress?.city || 'N/A'} → <span className="font-medium">À:</span> {announcement.deliveryAddress?.city || 'N/A'}
                                  </p>
                                </div>
                              </div>
                            </div>
                            {announcement.amount && (
                              <div className="flex items-center gap-1 bg-green-50 px-2 py-1 rounded flex-shrink-0">
                                <DollarSign className="w-3 h-3 text-green-600" />
                                <span className="text-sm font-semibold text-green-700">{fmt(announcement.amount)}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
          {/* Livraisons Tab */}
          {activeTab === 'livraisons' && (
            <section className="py-8 sm:py-12 bg-background min-h-[60vh]">
              <div className="max-w-7xl mx-auto">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-2xl font-bold text-foreground">Mes Livraisons</h2>
                    <p className="text-sm text-muted-foreground mt-1">Suivez vos livraisons en cours et passées</p>
                  </div>
                  <Button
                    className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-semibold"
                    onClick={() => router.push('/pre-expedition?next=/expedition/user')}
                  >
                    <Plus className="w-5 h-5 mr-2" />
                    Nouvelle mission
                  </Button>
                </div>
                <Card className="py-16">
                  <CardContent className="flex flex-col items-center justify-center text-center">
                    <Package className="w-12 h-12 text-gray-300 mb-4" />
                    <h3 className="text-lg font-semibold text-foreground/90 mb-2">Aucune livraison</h3>
                    <p className="text-sm text-muted-foreground max-w-md">Vos livraisons actives apparaîtront ici. Créez une mission pour commencer.</p>
                  </CardContent>
                </Card>
              </div>
            </section>
          )}

          {/* Historique Tab */}
          {activeTab === 'historique' && (
            <section className="py-8 sm:py-12 bg-background min-h-[60vh]">
              <div className="max-w-7xl mx-auto">
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-foreground">Historique</h2>
                  <p className="text-sm text-muted-foreground mt-1">Consultez l'historique de vos missions</p>
                </div>
                {loading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
                  </div>
                ) : myAnnouncements.filter(a => a.status === 'DELIVERED' || a.status === 'COMPLETED').length === 0 ? (
                  <Card className="py-16">
                    <CardContent className="flex flex-col items-center justify-center text-center">
                      <History className="w-12 h-12 text-gray-300 mb-4" />
                      <h3 className="text-lg font-semibold text-foreground/90 mb-2">Aucun historique</h3>
                      <p className="text-sm text-muted-foreground max-w-md">Vos missions terminées apparaîtront ici.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4">
                    {myAnnouncements
                      .filter(a => a.status === 'DELIVERED' || a.status === 'COMPLETED')
                      .map((announcement) => (
                        <Card key={announcement.id} className="border border-border shadow-sm hover:shadow-md transition-shadow cursor-pointer" onClick={() => { setSelectedAnnouncement(announcement); setDetailsOpen(true) }}>
                          <CardContent className="p-4 sm:p-5">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-2">
                                  <span className="font-semibold text-foreground truncate">{announcement.title}</span>
                                  <Badge className="bg-green-100 text-green-700 border-green-200">
                                    <CheckCircle2 className="w-3 h-3 mr-1" />
                                    Livrée
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                  <Navigation className="w-4 h-4 text-muted-foreground" />
                                  <span className="truncate">{announcement.pickupAddress?.city || 'N/A'} → {announcement.deliveryAddress?.city || 'N/A'}</span>
                                </div>
                              </div>
                              {announcement.amount && (
                                <div className="flex items-center gap-1 bg-green-50 px-2 py-1 rounded flex-shrink-0">
                                  <DollarSign className="w-3 h-3 text-green-600" />
                                  <span className="text-sm font-semibold text-green-700">{fmt(announcement.amount)}</span>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {activeTab === 'augmenter' && (
            <div className="max-w-7xl mx-auto space-y-6">
              <div className="mb-2">
                <h2 className="text-2xl md:text-3xl font-bold">
                  {user?.clientId && user?.deliveryPersonId ? 'Basculer de profil' : 'Augmenter votre profil'}
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  {user?.clientId && user?.deliveryPersonId
                    ? 'Vous avez les deux comptes. Basculez d\'un dashboard à l\'autre.'
                    : 'Créez un second profil pour accéder à plus de fonctionnalités.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl mx-auto">
                {/* Go — toujours masqué ici car on est déjà sur Go */}

                {/* Freelancer — masqué si on a déjà un compte Freelancer */}
                {!user?.deliveryPersonId && (
                  <Card className="relative overflow-hidden border-2 border-border hover:border-orange-300 transition-all hover:shadow-xl cursor-pointer group">
                    <CardContent className="p-6 flex flex-col items-center text-center space-y-4">
                      <div className="w-16 h-16 bg-gradient-to-br from-orange-600 to-red-500 rounded-2xl flex items-center justify-center">
                        <Crown className="w-8 h-8 text-white" />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-foreground">Freelancer</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                          Espace livreur. Accédez aux missions, acceptez des missions et gagnez de l'argent.
                        </p>
                      </div>
                      <div className="w-full space-y-2 text-sm text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                          <span>Toutes les missions disponibles</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                          <span>Support prioritaire 24/7</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                          <span>Wallet et retraits flexibles</span>
                        </div>
                      </div>
                      <Button
                        className="w-full bg-gradient-to-r from-orange-600 to-red-500 hover:from-orange-700 hover:to-red-600 text-white h-12 text-base font-semibold"
                        onClick={() => router.push('/inscription?role=livreur&step=2')}
                      >
                        <ArrowUpRight className="w-4 h-4 mr-2" />
                        Devenir Freelancer
                      </Button>
                    </CardContent>
                  </Card>
                )}

                {/* Switch si on a déjà les 2 comptes */}
                {user?.clientId && user?.deliveryPersonId && (
                  <div className="md:col-span-2 flex flex-col items-center gap-4 py-8">
                    <div className="inline-flex items-center gap-2 bg-primary/10 text-orange-700 px-4 py-2 rounded-lg text-sm font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      Vous avez les deux profils.
                    </div>
                    <Button
                      className="bg-gradient-to-r from-orange-600 to-red-500 hover:from-orange-700 hover:to-red-600 text-white h-12 px-8 text-base font-semibold"
                      onClick={() => router.push('/freelancer')}
                    >
                      <Crown className="w-4 h-4 mr-2" />
                      Basculer vers Freelancer
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Profil Tab ─────────────────────────────────────────────── */}
          {activeTab === 'profil' && (
            <div className="max-w-4xl mx-auto space-y-6" suppressHydrationWarning>
              {!profilShowContent ? (
                <div className="flex flex-col items-center justify-center py-20 animate-pulse">
                  <div className="w-16 h-16 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mb-4" />
                  <p className="text-muted-foreground font-medium">Chargement de votre profil...</p>
                </div>
              ) : (
                <>
                  <Card className="bg-gradient-to-r from-orange-500 to-amber-500 text-white border-0 shadow-lg">
                    <CardContent className="p-6">
                      <div className="flex items-center gap-6">
                        <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center border-4 border-white/30">
                          <User className="w-10 h-10 text-white" />
                        </div>
                        <div className="flex-1">
                          <h2 className="text-2xl font-bold mb-1">{clientData.lastName} {clientData.firstName}</h2>
                          <div className="flex items-center gap-4 text-sm opacity-90">
                            <div className="flex items-center gap-1">
                              <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                              <span className="font-semibold">{clientData.rating}</span>
                            </div>
                            <span>•</span>
                            <span>Membre depuis {formatProfilDate(clientData.memberSince)}</span>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <User className="w-5 h-5 text-orange-600" />Informations personnelles
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-sm font-medium">Nom {profilIsEditing && <span className="text-red-500">*</span>}</label>
                          {profilIsEditing
                            ? <input value={editedData.lastName} onChange={e => setEditedData({ ...editedData, lastName: e.target.value })} className="mt-1 w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-orange-500" />
                            : <div className="flex items-center gap-2 p-3 bg-muted rounded-lg mt-1"><User className="w-5 h-5 text-muted-foreground" /><span className="font-medium">{clientData.lastName}</span></div>}
                        </div>
                        <div>
                          <label className="text-sm font-medium">Prénom {profilIsEditing && <span className="text-red-500">*</span>}</label>
                          {profilIsEditing
                            ? <input value={editedData.firstName} onChange={e => setEditedData({ ...editedData, firstName: e.target.value })} className="mt-1 w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-orange-500" />
                            : <div className="flex items-center gap-2 p-3 bg-muted rounded-lg mt-1"><User className="w-5 h-5 text-muted-foreground" /><span className="font-medium">{clientData.firstName}</span></div>}
                        </div>
                        <div>
                          <label className="text-sm font-medium">Email {profilIsEditing && <span className="text-red-500">*</span>}</label>
                          {profilIsEditing
                            ? <input type="email" value={editedData.email} onChange={e => setEditedData({ ...editedData, email: e.target.value })} className="mt-1 w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-orange-500" />
                            : <div className="flex items-center gap-2 p-3 bg-muted rounded-lg mt-1"><Mail className="w-5 h-5 text-muted-foreground" /><span className="font-medium">{clientData.email}</span></div>}
                        </div>
                        <div>
                          <label className="text-sm font-medium">Mot de passe {profilIsEditing && <span className="text-red-500">*</span>}</label>
                          {profilIsEditing ? (
                            <div className="relative mt-1">
                              <input type={profilShowPassword ? 'text' : 'password'} value={editedData.password} onChange={e => setEditedData({ ...editedData, password: e.target.value })} className="w-full border rounded-md px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-1 focus:ring-orange-500" />
                              <button type="button" onClick={() => setProfilShowPassword(!profilShowPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-orange-500">
                                {profilShowPassword ? <Eye size={20} /> : <EyeOff size={20} />}
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 p-3 bg-muted rounded-lg mt-1 relative pr-10 min-h-[52px]">
                              <Lock className="w-5 h-5 text-muted-foreground shrink-0" />
                              <span className="font-medium truncate">{profilShowPassword ? clientData.password : '********'}</span>
                              <button type="button" onClick={() => setProfilShowPassword(!profilShowPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-orange-500">
                                {profilShowPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      {profilIsEditing && (
                        <div className="flex gap-3 pt-4">
                          <Button onClick={handleProfilSave} disabled={profilIsLoading} className="flex-1 bg-gradient-to-r from-orange-500 to-amber-500 text-white">
                            <span className="flex items-center justify-center gap-2">
                              {profilIsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                              Enregistrer
                            </span>
                          </Button>
                          <Button onClick={() => { setProfilIsEditing(false); setEditedData({ ...clientData }) }} variant="outline" className="flex-1">Annuler</Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle className="flex items-center gap-2"><Settings className="w-5 h-5 text-orange-600" />Actions du compte</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                      <Button onClick={() => setProfilIsEditing(true)} variant="outline" className="w-full justify-start h-12 border-2 border-orange-200 hover:bg-primary/10 text-orange-700">
                        <Edit className="w-5 h-5 mr-3" />Modifier mon compte
                      </Button>
                      <Button onClick={logout} variant="outline" className="w-full justify-start h-12 border-2 border-blue-200 hover:bg-blue-50 text-blue-700">
                        <LogOut className="w-5 h-5 mr-3" />Déconnexion
                      </Button>
                      <Button onClick={() => setProfilShowDeleteDialog(true)} variant="outline" className="w-full justify-start h-12 border-2 border-red-200 hover:bg-red-50 text-red-600">
                        <Trash2 className="w-5 h-5 mr-3" />Supprimer le compte
                      </Button>
                    </CardContent>
                  </Card>

                  {profilShowDeleteDialog && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                      <Card className="max-w-md w-full border-2 border-orange-200">
                        <CardHeader>
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center">
                              <AlertTriangle className="w-6 h-6 text-orange-600" />
                            </div>
                            <div>
                              <CardTitle className="text-xl text-orange-900">Supprimer le compte ?</CardTitle>
                              <p className="text-sm text-orange-700 mt-1">Cette action est irréversible</p>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <p className="text-muted-foreground mb-6">Êtes-vous sûr ? Toutes vos données seront définitivement perdues.</p>
                          <div className="flex gap-3">
                            <Button onClick={() => setProfilShowDeleteDialog(false)} variant="outline" className="flex-1">Non</Button>
                            <Button onClick={handleProfilDelete} disabled={profilIsLoading} className="flex-1 bg-gradient-to-r from-orange-600 to-red-600 text-white">
                              {profilIsLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Trash2 className="w-4 h-4 mr-2" />}Oui
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Contacts Tab */}
          {activeTab === 'contacts' && (
            <section className="py-8 sm:py-12 bg-background min-h-[60vh]">
              <div className="max-w-3xl mx-auto">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-2xl font-bold text-foreground">Contacts</h2>
                    <p className="text-sm text-muted-foreground mt-1">Gérez vos destinataires fréquents</p>
                  </div>
                  <Button
                    className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-semibold"
                    onClick={() => setShowAddContactDialog(true)}
                  >
                    <Plus className="w-5 h-5 mr-2" />
                    Ajouter
                  </Button>
                </div>

                {contactsLoading ? (
                  <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-orange-500" /></div>
                ) : savedContacts.length === 0 ? (
                  <Card className="py-16">
                    <CardContent className="flex flex-col items-center justify-center text-center">
                      <Contact className="w-12 h-12 text-gray-300 mb-4" />
                      <h3 className="text-lg font-semibold text-foreground/90 mb-2">Aucun contact enregistré</h3>
                      <p className="text-sm text-muted-foreground max-w-md">Ajoutez vos destinataires fréquents pour les sélectionner rapidement lors de vos expéditions.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {savedContacts.map((contact) => (
                      <Card key={contact.id} className="border border-border hover:shadow-md transition-shadow">
                        <CardContent className="p-4 flex items-start gap-4">
                          <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-amber-500 rounded-full flex items-center justify-center flex-shrink-0">
                            <span className="text-white font-bold text-sm">{contact.firstName.charAt(0).toUpperCase()}{contact.lastName.charAt(0).toUpperCase()}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-semibold text-foreground">{contact.firstName} {contact.lastName}</span>
                              {contact.isDefault && (
                                <Badge className="bg-orange-100 text-orange-700 border-orange-200 text-[10px]">Par défaut</Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">{contact.email}</p>
                            <p className="text-sm text-muted-foreground">{contact.phone}</p>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-red-400 hover:text-red-600 hover:bg-red-50 flex-shrink-0"
                            onClick={async () => {
                              try {
                                await deleteContact(contact.id)
                                setSavedContacts(prev => prev.filter(c => c.id !== contact.id))
                                toast.success('Contact supprimé')
                              } catch {
                                toast.error('Impossible de supprimer le contact')
                              }
                            }}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

            {/* ── Tab: Support ── */}
            {activeTab === 'support' && (
              <SupportHub
                role="CLIENT"
                actorId={user?.actorId || user?.clientId || user?.id || ''}
                tenantId={user?.tenantId || ''}
                prefill={{
                  ...supportPrefill,
                  platform: supportPrefill.platform || 'FREELANCER',
                }}
              />
            )}

            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* ── Bottom nav mobile ── */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-background/95 backdrop-blur border-t border-border safe-area-pb">
        <div className="grid grid-cols-4 h-16">
          {[
            { tab: 'accueil', icon: LayoutDashboard, label: 'Accueil' },
            { tab: 'missions', icon: ClipboardList, label: 'Annonces' },
            { tab: 'livraisons', icon: Truck, label: 'Livraisons' },
            { tab: 'profil', icon: UserCircle, label: 'Profil' },
          ].map(item => {
            const Icon = item.icon
            const active = activeTab === item.tab
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => setActiveTab(item.tab)}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors',
                  active ? 'text-orange-600' : 'text-muted-foreground',
                )}
              >
                <Icon className={cn('w-5 h-5', active && 'text-orange-500')} />
                {item.label}
              </button>
            )
          })}
        </div>
      </nav>

      {/* Add Contact Dialog */}
      <Dialog open={showAddContactDialog} onOpenChange={setShowAddContactDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Contact className="w-5 h-5 text-orange-500" />
              Ajouter un contact
            </DialogTitle>
            <DialogDescription>Enregistrez un destinataire fréquent</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="uc-lastname">Nom <span className="text-red-500">*</span></Label>
              <Input
                id="uc-lastname"
                placeholder="Ex: Dupont"
                value={newContact.lastName}
                onChange={(e) => setNewContact({ ...newContact, lastName: e.target.value })}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="uc-firstname">Prénom <span className="text-red-500">*</span></Label>
              <Input
                id="uc-firstname"
                placeholder="Ex: Jean"
                value={newContact.firstName}
                onChange={(e) => setNewContact({ ...newContact, firstName: e.target.value })}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="uc-email">Email <span className="text-red-500">*</span></Label>
              <Input
                id="uc-email"
                type="email"
                placeholder="Ex: jean.dupont@email.com"
                value={newContact.email}
                onChange={(e) => setNewContact({ ...newContact, email: e.target.value })}
                className="mt-1.5"
                required
              />
            </div>
            <div>
              <Label htmlFor="uc-phone">Numéro de téléphone <span className="text-red-500">*</span></Label>
              <Input
                id="uc-phone"
                placeholder="Ex: +237 6XX XXX XXX"
                value={newContact.phone}
                onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                className="mt-1.5"
                required
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowAddContactDialog(false)}>Annuler</Button>
            <Button
              className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white"
              onClick={async () => {
                if (!newContact.lastName || !newContact.firstName || !newContact.email || !newContact.phone) {
                  toast.error('Veuillez remplir tous les champs')
                  return
                }
                const userId = user?.clientId || user?.id
                if (!userId) {
                  toast.error('Utilisateur non identifié')
                  return
                }
                try {
                  const created = await createContact({
                    userId,
                    firstName: newContact.firstName,
                    lastName: newContact.lastName,
                    email: newContact.email,
                    phone: newContact.phone,
                  })
                  setSavedContacts(prev => [...prev, {
                    id: created.id,
                    firstName: created.firstName,
                    lastName: created.lastName,
                    phone: created.phone || '',
                    email: created.email || '',
                    isDefault: prev.length === 0,
                  }])
                  setNewContact({ lastName: '', firstName: '', phone: '', email: '' })
                  setShowAddContactDialog(false)
                  toast.success('Contact ajouté avec succès')
                } catch {
                  toast.error('Impossible d’ajouter le contact')
                }
              }}
            >
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FloatingChatWidget />
    </div>
  )
}

export default withAuth(GoLanding, ['CLIENT'])