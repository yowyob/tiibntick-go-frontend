'use client';
import { ThemeToggle } from '@/components/theme-toggle'

import { useState, useEffect, useRef, type ReactNode, type MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { motion, useMotionTemplate, useMotionValue } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import {
  Package,
  Truck,
  Shield,
  DollarSign,
  Route,
  CheckCircle,
  ArrowRight,
  MapPin,
  Mail,
  Phone,
  Navigation,
  Scale,
  MessageSquare,
  HandCoins,
  UserCheck,
  Search,
  BadgeCheck,
  Sparkles,
  AlertTriangle,
  ShieldAlert,
  FileUp,
  Clock,
  Gavel,
  Link2,
} from 'lucide-react';

function HoverGlowCard({
  children,
  className = '',
  glowClass = 'bg-orange-400/25',
}: {
  children: ReactNode
  className?: string
  glowClass?: string
}) {
  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const { left, top } = e.currentTarget.getBoundingClientRect()
    mouseX.set(e.clientX - left)
    mouseY.set(e.clientY - top)
  }

  const maskImage = useMotionTemplate`radial-gradient(220px circle at ${mouseX}px ${mouseY}px, white, transparent)`

  return (
    <motion.div
      className={`group relative overflow-hidden ${className}`}
      onMouseMove={handleMouseMove}
      whileHover={{ y: -6, scale: 1.015 }}
      transition={{ type: 'spring', stiffness: 380, damping: 24 }}
    >
      <motion.div
        className={`pointer-events-none absolute -inset-px opacity-0 transition-opacity duration-300 group-hover:opacity-100 ${glowClass}`}
        style={{ maskImage, WebkitMaskImage: maskImage as unknown as string }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  )
}

function ConceptCard({
  icon: Icon,
  title,
  text,
  index,
}: {
  icon: LucideIcon
  title: string
  text: string
  index: number
}) {
  return (
    <HoverGlowCard className="rounded-2xl border border-border bg-card shadow-sm hover:border-orange-300 hover:shadow-xl hover:shadow-orange-500/10 transition-colors">
      <motion.div
        className="p-6 h-full"
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-60px' }}
        transition={{ duration: 0.35, delay: index * 0.08 }}
      >
        <motion.div
          className="w-12 h-12 rounded-xl bg-orange-100 flex items-center justify-center mb-4"
          whileHover={{ rotate: [-4, 4, 0], scale: 1.12 }}
          transition={{ duration: 0.35 }}
        >
          <Icon className="w-6 h-6 text-orange-600" />
        </motion.div>
        <h3 className="text-lg font-semibold text-foreground mb-2 group-hover:text-orange-700 transition-colors duration-200">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground leading-relaxed">{text}</p>
        <motion.div
          className="mt-4 h-0.5 w-0 rounded-full bg-gradient-to-r from-orange-500 to-amber-400 group-hover:w-full transition-all duration-500"
          aria-hidden
        />
      </motion.div>
    </HoverGlowCard>
  )
}

function FlowStep({
  step,
  title,
  desc,
  tone,
  delay = 0,
}: {
  step: string
  title: string
  desc: string
  tone: 'sky' | 'orange'
  delay?: number
}) {
  const ring =
    tone === 'sky'
      ? 'bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 group-hover/step:bg-sky-500 group-hover/step:text-white'
      : 'bg-orange-100 dark:bg-orange-900/60 text-orange-700 dark:text-orange-300 group-hover/step:bg-orange-500 group-hover/step:text-white'

  return (
    <motion.li
      className="group/step flex gap-3 cursor-default rounded-xl p-2 -mx-2 hover:bg-muted/50 transition-colors"
      initial={{ opacity: 0, x: tone === 'sky' ? -12 : 12 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.3, delay }}
      whileHover={{ x: 4 }}
    >
      <motion.span
        className={`flex-shrink-0 w-8 h-8 rounded-full text-sm font-bold flex items-center justify-center transition-colors duration-200 ${ring}`}
        whileHover={{ scale: 1.15 }}
      >
        {step}
      </motion.span>
      <div>
        <p className="font-semibold text-foreground text-sm group-hover/step:translate-x-0.5 transition-transform">
          {title}
        </p>
        <p className="text-sm text-muted-foreground">{desc}</p>
      </div>
    </motion.li>
  )
}

function ChatBubble({
  side,
  label,
  children,
  tone,
  delay,
}: {
  side: 'left' | 'right'
  label: string
  children: ReactNode
  tone: 'sky' | 'orange' | 'muted'
  delay: number
}) {
  const bubble =
    tone === 'sky'
      ? 'bg-sky-50 dark:bg-sky-950/40'
      : tone === 'orange'
        ? 'bg-orange-50 dark:bg-orange-950/40'
        : 'bg-muted'
  const labelColor =
    tone === 'sky' ? 'text-sky-700' : tone === 'orange' ? 'text-orange-700' : 'text-foreground'

  return (
    <motion.div
      className={`flex gap-3 ${side === 'right' ? 'justify-end' : ''}`}
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true }}
      transition={{ type: 'spring', stiffness: 320, damping: 22, delay }}
      whileHover={{ scale: 1.02, y: -2 }}
    >
      {side === 'left' && <span className={`font-bold ${labelColor} shrink-0`}>{label}</span>}
      <p
        className={`text-muted-foreground ${bubble} rounded-2xl px-4 py-2.5 shadow-sm hover:shadow-md transition-shadow ${
          side === 'left' ? 'rounded-tl-sm' : 'rounded-tr-sm max-w-[85%]'
        }`}
      >
        {children}
      </p>
      {side === 'right' && <span className="font-bold text-foreground shrink-0">{label}</span>}
    </motion.div>
  )
}

export default function TiiBnTickFreelancerLandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      const nav = navRef.current;
      if (nav) {
        if (window.scrollY > 20) {
          nav.classList.add('shadow-md');
        } else {
          nav.classList.remove('shadow-md');
        }
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Navigation */}
      <nav ref={navRef} className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur border-b border-border transition-shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-8">
              <Link href="/" className="flex items-center gap-2">
                <div className="w-10 h-10 bg-[#e67e22] rounded-xl flex items-center justify-center">
                  <Package className="w-6 h-6 text-white" />
                </div>
                <span className="text-2xl font-bold text-foreground">
                  TiiB<span className="text-orange-500">n</span>Tick
                </span>
                <Badge className="ml-2 bg-orange-100 text-orange-700 hover:bg-orange-200 hidden sm:inline-flex">Freelancer</Badge>
              </Link>
              <div className="hidden md:flex items-center gap-6">
                <a href="#freelancer" className="text-orange-600 font-bold border-b-2 border-orange-600 pb-1 text-sm">Freelancer</a>
                <a href="#asymetrie" className="text-muted-foreground hover:text-orange-600 font-medium transition-colors text-sm">Asymétrie</a>
                <a href="#confiance" className="text-muted-foreground hover:text-orange-600 font-medium transition-colors text-sm">Incidents & litiges</a>
                <a href="#solutions" className="text-muted-foreground hover:text-orange-600 font-medium transition-colors text-sm">Solutions</a>
                <a href="#resources" className="text-muted-foreground hover:text-orange-600 font-medium transition-colors text-sm">Resources</a>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <ThemeToggle />
              <Link href="/connexion" className="text-foreground/90 hover:text-orange-600 font-medium transition-colors px-4 py-2 hidden sm:block">Connexion</Link>
              <Link href="/inscription?role=freelancer" className="hidden sm:flex bg-[#e67e22] hover:bg-[#d35400] text-white font-medium px-5 py-2.5 rounded-lg transition-all shadow-md items-center justify-center">S&apos;inscrire</Link>
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden p-2 rounded-lg hover:bg-muted transition-colors"
              >
                {mobileMenuOpen ? <span className="w-6 h-6 flex items-center justify-center text-2xl leading-none">&times;</span> : (
                  <svg className="w-6 h-6 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                )}
              </button>
            </div>
          </div>
        </div>
        {mobileMenuOpen && (
          <div className="md:hidden bg-card border-t border-border px-4 py-4">
            <div className="flex flex-col gap-3">
              <a href="#freelancer" className="text-orange-600 font-bold py-2" onClick={() => setMobileMenuOpen(false)}>Freelancer</a>
              <a href="#asymetrie" className="text-muted-foreground hover:text-orange-600 font-medium py-2" onClick={() => setMobileMenuOpen(false)}>Asymétrie</a>
              <a href="#confiance" className="text-muted-foreground hover:text-orange-600 font-medium py-2" onClick={() => setMobileMenuOpen(false)}>Incidents & litiges</a>
              <a href="#solutions" className="text-muted-foreground hover:text-orange-600 font-medium py-2" onClick={() => setMobileMenuOpen(false)}>Solutions</a>
              <a href="#resources" className="text-muted-foreground hover:text-orange-600 font-medium py-2" onClick={() => setMobileMenuOpen(false)}>Resources</a>
              <Link href="/connexion" className="text-muted-foreground font-medium py-2 text-left">Connexion</Link>
              <Link href="/inscription?role=freelancer" className="w-full">
                <Button className="w-full bg-[#e67e22] hover:bg-[#d35400] text-white font-medium rounded-lg">S&apos;inscrire</Button>
              </Link>
            </div>
          </div>
        )}
      </nav>

      <main className="pt-16">
        {/* Hero Section */}
        <section id="freelancer" className="relative min-h-[700px] flex items-center py-20 overflow-hidden scroll-mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
            <motion.div
              className="space-y-8"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
            >
              <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-200 text-xs sm:text-sm px-3 sm:px-4 py-2">
                <Shield className="w-4 h-4 mr-2" />
                Solution pour Livreurs Indépendants
              </Badge>
              <h1 className="text-3xl sm:text-4xl lg:text-6xl font-bold text-foreground mb-4 leading-tight">
                TiiB<span className="text-orange-500">n</span>Tick{' '}
                <span className="text-[#e67e22]">
                  Freelancer.
                </span>
              </h1>
              <p className="text-base sm:text-lg lg:text-xl text-muted-foreground max-w-lg">
                Professionnalisez vos courses&nbsp;: acceptez des missions à prix fixe (Go) ou proposez vos tarifs
                sur des demandes de devis (Freelancer). Profil vérifié, revenus suivis, livraisons structurées.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                <Button
                  asChild
                  size="lg"
                  className="bg-[#e67e22] hover:bg-[#d35400] text-white text-base sm:text-lg px-6 sm:px-8 py-4 sm:py-6 rounded-lg font-semibold shadow-lg hover:shadow-xl transition-all w-full sm:w-auto"
                >
                  <Link href="/inscription?role=freelancer">
                    Devenir Freelancer
                    <ArrowRight className="ml-2 w-5 h-5" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-2 border-border text-foreground/90 hover:border-orange-500 hover:text-orange-600 text-base sm:text-lg px-6 sm:px-8 py-4 sm:py-6 rounded-xl font-semibold w-full sm:w-auto"
                >
                  <a href="#asymetrie">Voir l&apos;asymétrie Go / Freelancer</a>
                </Button>
              </div>
              <div className="flex items-center gap-6 pt-4">
                <div className="flex -space-x-3">
                  <div
                    className="w-10 h-10 rounded-full border-2 border-white bg-muted bg-cover bg-center"
                    style={{ backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuCLqhqJ8pitSI3Fl4eR_vAC57CWAp9o0do0t3rmS0sVdgQg0iCT9KRYrwndtk0jYJi02-Bp1j7cfK9JCMwcvbaUcP0Waq1jSy7JK_QpjgtEBgBOjy043x5gWiSc3daJ2xb6BvZTnsQn4RyPZtl_PB742zyQhhK3lKkxXE3JT2ls0RXN6oll_7w5ef_6juqh7BcieSnGcJcFeLYfu_zHer-PRUi65Hj6qHKSbS8w8hEX9Cc1GVGpSXZG')" }}
                  />
                  <div
                    className="w-10 h-10 rounded-full border-2 border-white bg-muted bg-cover bg-center"
                    style={{ backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuBWRIOrTTxWYllG63F5ihNWh15WEvtF1FWAhXWwYyNwvtAcMUjee_q4_iFAvD7Gtqz34WyHSbZotyJDSBHEP2LEuPPC6iOgPTu8YCNLKmBDUAR-TTG-034EBdWrDLjoxI5b63H6Je1khhVi9wAu6QSnR_W5G9yujpFGC2jC4SY4JxT0jnWuAZVCNI8NOZzcrQhHEM49a9TqvIrIL8XZ3cgR-aFkRxyNZJdZt4daTC6zNE6DpzeNnUUN')" }}
                  />
                  <div
                    className="w-10 h-10 rounded-full border-2 border-white bg-muted bg-cover bg-center"
                    style={{ backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuD7WpQs6UpM17tjlcXMdK2XJ7sjCWxx4SDp5rj4oJoOnVTKBXSCslJl28Zcjbyd25k-nGTddYIF5u4eBskGnSuSEVA5JFDIrt_jJdIeEV_6kvBohLhTQAp64r-_lmJnt2w3VU4sa7E46KC5QiPIiXio4w1b2mPnarxRgvGp65wTheWFsmNw8cFyuFZkiKUMCfNrJOg2hjXEHTL2_VNJgxhPRYC6HwocR5wj2PwRr66Wci_zIq-fSDte')" }}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  <span className="font-bold text-foreground">+15,000</span> livreurs nous font confiance
                </p>
              </div>
            </motion.div>
            <motion.div
              className="relative group"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.15 }}
            >
              <div className="absolute -inset-4 bg-orange-200/30 rounded-full blur-3xl group-hover:bg-orange-300/40 transition-all duration-500" />
              <img
                className="relative w-full rounded-2xl shadow-2xl z-10 transition-transform duration-500 group-hover:scale-[1.02]"
                alt="Un livreur africain sur une moto jaune avec des colis, utilisant l'application TiiBnTick"
                src="/hero-orange.png"
              />
            </motion.div>
          </div>
        </section>

        {/* ── Asymétrie d'information ─────────────────────────────────────── */}
        <section id="asymetrie" className="py-20 px-4 sm:px-6 lg:px-8 bg-background scroll-mt-16">
          <div className="max-w-7xl mx-auto">
            <motion.div
              className="text-center mb-14 max-w-3xl mx-auto"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-80px' }}
              transition={{ duration: 0.45 }}
            >
              <motion.div
                className="inline-flex"
                whileHover={{ scale: 1.05 }}
                transition={{ type: 'spring', stiffness: 400, damping: 18 }}
              >
                <Badge className="mb-4 bg-orange-100 text-orange-700 hover:bg-orange-200 cursor-default">
                  <motion.span
                    animate={{ rotate: [0, -12, 12, 0] }}
                    transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 3 }}
                    className="inline-flex"
                  >
                    <Scale className="w-3.5 h-3.5 mr-1.5" />
                  </motion.span>
                  Cœur du modèle TiiBnTick
                </Badge>
              </motion.div>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
                L&apos;asymétrie d&apos;information, expliquée
              </h2>
              <p className="text-lg text-muted-foreground leading-relaxed">
                Sur une marketplace de livraison, la question centrale est&nbsp;:{' '}
                <strong className="text-foreground">qui connaît le prix, et à quel moment&nbsp;?</strong>{' '}
                TiiBnTick propose deux modes complémentaires — <strong className="text-foreground">Go</strong> et{' '}
                <strong className="text-foreground">Freelancer</strong> — selon que le client fixe le tarif
                ou que les livreurs le proposent.
              </p>
            </motion.div>

            {/* Concept en 3 points */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-16">
              <ConceptCard
                index={0}
                icon={Search}
                title="Qui détient l’info prix ?"
                text="En Go, le client publie un montant connu. En Freelancer, le besoin est publié sans tarif : ce sont les livreurs qui révèlent leur prix."
              />
              <ConceptCard
                index={1}
                icon={HandCoins}
                title="Comment se forme le marché ?"
                text="Go = marché à prix affiché (intérêt « je suis partant »). Freelancer = marché aux devis (offres concurrentes, éventuellement négociées)."
              />
              <ConceptCard
                index={2}
                icon={UserCheck}
                title="Qui décide l’assignation ?"
                text="Dans les deux cas, le client choisit le livreur. En Freelancer, ce choix s’appuie aussi sur le prix proposé et le dialogue."
              />
            </div>

            {/* Comparaison Go vs Freelancer */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 mb-6">
              {/* GO */}
              <HoverGlowCard
                glowClass="bg-sky-400/30"
                className="rounded-2xl border-2 border-sky-200 dark:border-sky-900/50 bg-card shadow-sm hover:border-sky-400 hover:shadow-xl hover:shadow-sky-500/15 transition-colors"
              >
                <motion.article
                  initial={{ opacity: 0, x: -16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.4 }}
                >
                  <div className="bg-sky-50 dark:bg-sky-950/40 px-6 py-5 border-b border-sky-100 dark:border-sky-900/50">
                    <div className="flex items-center gap-3 mb-2">
                      <Badge className="bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200">TiiBnTick Go</Badge>
                      <span className="text-xs font-medium text-sky-700 dark:text-sky-300">Prix fixe · FIXED</span>
                    </div>
                    <h3 className="text-2xl font-bold text-foreground group-hover:text-sky-800 dark:group-hover:text-sky-200 transition-colors">
                      Le client dit le prix
                    </h3>
                    <p className="text-sm text-muted-foreground mt-2">
                      « J’ai besoin d’un service et je paie tel montant. »
                    </p>
                  </div>
                  <div className="p-6 space-y-5">
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Idéal quand le tarif est déjà calculé (distance, type de colis, grille plateforme).
                      Le livreur ne négocie pas&nbsp;: il se positionne s’il accepte les conditions affichées.
                    </p>
                    <ol className="space-y-1">
                      <FlowStep tone="sky" delay={0.05} step="1" title="Publication" desc="Le client crée l’expédition et fixe le montant (paiement / engagement)." />
                      <FlowStep tone="sky" delay={0.1} step="2" title="Candidatures" desc="Les livreurs intéressés répondent simplement : « Je suis partant. »" />
                      <FlowStep tone="sky" delay={0.15} step="3" title="Choix" desc="Le client sélectionne le meilleur profil (note, proximité, historique)." />
                      <FlowStep tone="sky" delay={0.2} step="4" title="Livraison" desc="La mission est assignée ; le suivi temps réel démarre." />
                    </ol>
                    <motion.div
                      className="rounded-xl bg-sky-50/80 dark:bg-sky-950/30 p-4 text-sm border border-transparent hover:border-sky-200 dark:hover:border-sky-800 transition-colors"
                      whileHover={{ scale: 1.02 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                    >
                      <p className="font-semibold text-foreground mb-1 flex items-center gap-2">
                        <BadgeCheck className="w-4 h-4 text-sky-600" />
                        Information côté livreur
                      </p>
                      <p className="text-muted-foreground">
                        Le prix est <em>connu dès le départ</em>. L’incertitude porte sur la sélection, pas sur le tarif.
                      </p>
                    </motion.div>
                  </div>
                </motion.article>
              </HoverGlowCard>

              {/* FREELANCER */}
              <HoverGlowCard
                glowClass="bg-orange-400/30"
                className="rounded-2xl border-2 border-orange-200 dark:border-orange-900/50 bg-card shadow-sm hover:border-orange-400 hover:shadow-xl hover:shadow-orange-500/15 transition-colors"
              >
                <motion.article
                  initial={{ opacity: 0, x: 16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.4 }}
                >
                  <div className="bg-orange-50 dark:bg-orange-950/40 px-6 py-5 border-b border-orange-100 dark:border-orange-900/50">
                    <div className="flex items-center gap-3 mb-2">
                      <Badge className="bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200">TiiBnTick Freelancer</Badge>
                      <span className="text-xs font-medium text-orange-700 dark:text-orange-300">Devis · QUOTE</span>
                    </div>
                    <h3 className="text-2xl font-bold text-foreground group-hover:text-orange-700 transition-colors">
                      Les livreurs proposent le prix
                    </h3>
                    <p className="text-sm text-muted-foreground mt-2">
                      « J’ai besoin d’un service — combien cela coûte&nbsp;? »
                    </p>
                  </div>
                  <div className="p-6 space-y-5">
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Idéal pour des courses atypiques, urgentes ou hors grille. Le marché révèle les tarifs
                      via la concurrence entre livreurs — avec marchandage optionnel en chat.
                    </p>
                    <ol className="space-y-1">
                      <FlowStep tone="orange" delay={0.05} step="1" title="Demande de devis" desc="Le client publie le besoin sans montant : trajet, colis, contraintes." />
                      <FlowStep tone="orange" delay={0.1} step="2" title="Offres" desc="Chaque livreur répond : « Je le fais à X FCFA » (+ message optionnel)." />
                      <FlowStep tone="orange" delay={0.15} step="3" title="Comparaison & chat" desc="Le client compare les offres et peut négocier avant d’accepter." />
                      <FlowStep tone="orange" delay={0.2} step="4" title="Accord & livraison" desc="L’offre choisie fige le prix ; la livraison est assignée et suivie." />
                    </ol>
                    <motion.div
                      className="rounded-xl bg-orange-50/80 dark:bg-orange-950/30 p-4 text-sm border border-transparent hover:border-orange-200 dark:hover:border-orange-800 transition-colors"
                      whileHover={{ scale: 1.02 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                    >
                      <p className="font-semibold text-foreground mb-1 flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-orange-600" />
                        Information côté client
                      </p>
                      <p className="text-muted-foreground">
                        Le prix est <em>découvert</em> grâce aux offres. L’incertitude initiale se résout par concurrence et dialogue.
                      </p>
                    </motion.div>
                  </div>
                </motion.article>
              </HoverGlowCard>
            </div>
          </div>
        </section>

        {/* Tableau comparatif */}
        <section id="comparer" className="py-16 px-4 sm:px-6 lg:px-8 bg-card scroll-mt-16">
          <div className="max-w-5xl mx-auto">
            <motion.div
              className="text-center mb-10"
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35 }}
            >
              <Badge className="mb-4 bg-orange-100 text-orange-700 hover:bg-orange-200">
                <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                Vue d’ensemble
              </Badge>
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-3">
                Go ou Freelancer — que choisir&nbsp;?
              </h2>
              <p className="text-muted-foreground max-w-2xl mx-auto">
                Même plateforme, même suivi de livraison — deux façons de faire émerger le prix et l’accord.
              </p>
            </motion.div>

            <motion.div
              className="overflow-x-auto rounded-2xl border border-border shadow-sm hover:shadow-lg transition-shadow duration-300"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4 }}
            >
              <table className="w-full text-sm text-left min-w-[640px]">
                <thead>
                  <tr className="bg-muted/60 border-b border-border">
                    <th className="px-4 py-3.5 font-semibold text-foreground w-[28%]">Critère</th>
                    <th className="px-4 py-3.5 font-semibold text-sky-800 dark:text-sky-300 w-[36%]">Go</th>
                    <th className="px-4 py-3.5 font-semibold text-orange-800 dark:text-orange-300 w-[36%]">Freelancer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {[
                    ['Prix à la publication', 'Fixé par le client / la grille', 'Absent — « Combien cela coûte ? »'],
                    ['Réponse du livreur', '« Je suis partant » (sans prix)', 'Offre chiffrée (X FCFA)'],
                    ['Négociation', 'Non', 'Optionnelle via chat'],
                    ['Choix du client', 'Meilleur profil parmi les partants', 'Meilleure offre (prix + profil)'],
                    ['Quand payer / figer le tarif', 'Dès la création de l’annonce', 'Après acceptation d’une offre'],
                    ['Cas d’usage typique', 'Courses standard, délai court', 'Trajets atypiques, devis ouverts'],
                  ].map(([critere, go, free], i) => (
                    <motion.tr
                      key={critere}
                      className="hover:bg-orange-50/60 dark:hover:bg-orange-950/20 transition-colors cursor-default"
                      initial={{ opacity: 0, x: -8 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.05, duration: 0.25 }}
                      whileHover={{ scale: 1.005 }}
                    >
                      <td className="px-4 py-3.5 font-medium text-foreground">{critere}</td>
                      <td className="px-4 py-3.5 text-muted-foreground hover:text-sky-800 dark:hover:text-sky-300 transition-colors">{go}</td>
                      <td className="px-4 py-3.5 text-muted-foreground hover:text-orange-700 dark:hover:text-orange-300 transition-colors">{free}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </motion.div>

            <motion.div
              className="mt-8 flex flex-col sm:flex-row gap-3 justify-center"
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
            >
              <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                <Button asChild className="bg-[#e67e22] hover:bg-[#d35400] text-white w-full sm:w-auto shadow-md hover:shadow-orange-500/30">
                  <Link href="/inscription?role=freelancer">
                    Devenir livreur Freelancer
                    <ArrowRight className="ml-2 w-4 h-4" />
                  </Link>
                </Button>
              </motion.div>
              <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                <Button asChild variant="outline" className="border-2 w-full sm:w-auto">
                  <Link href="/expedition/user">Demander un devis (client)</Link>
                </Button>
              </motion.div>
              <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                <Button asChild variant="outline" className="border-2 border-sky-300 text-sky-800 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/40 w-full sm:w-auto">
                  <Link href="/expedition/go">Envoyer en mode Go</Link>
                </Button>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* Dialogue illustratif */}
        <section className="py-16 px-4 sm:px-6 lg:px-8 bg-background">
          <div className="max-w-7xl mx-auto">
            <motion.div
              className="text-center mb-12"
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-3">
                En pratique : deux conversations
              </h2>
              <p className="text-muted-foreground max-w-2xl mx-auto">
                L’asymétrie se lit dans l’échange entre client et livreur — voici le scénario type de chaque mode.
              </p>
            </motion.div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <HoverGlowCard
                glowClass="bg-sky-400/20"
                className="rounded-2xl border border-border bg-card shadow-sm hover:border-sky-300 hover:shadow-lg transition-colors"
              >
                <div className="p-6 sm:p-8 space-y-4 text-sm">
                  <Badge className="bg-sky-100 text-sky-800">Scénario Go</Badge>
                  <ChatBubble side="left" label="Client" tone="sky" delay={0.05}>
                    J’ai besoin d’une livraison Cocody → Plateau. Je paie <strong className="text-foreground">2&nbsp;500 FCFA</strong>.
                  </ChatBubble>
                  <ChatBubble side="right" label="Livreur" tone="muted" delay={0.15}>
                    Je suis partant. Profil vérifié, 4,8 ★.
                  </ChatBubble>
                  <ChatBubble side="left" label="Client" tone="sky" delay={0.25}>
                    Je vous assigne. La livraison commence.
                  </ChatBubble>
                </div>
              </HoverGlowCard>

              <HoverGlowCard
                glowClass="bg-orange-400/25"
                className="rounded-2xl border border-border bg-card shadow-sm hover:border-orange-300 hover:shadow-lg transition-colors"
              >
                <div className="p-6 sm:p-8 space-y-4 text-sm">
                  <Badge className="bg-orange-100 text-orange-800">Scénario Freelancer</Badge>
                  <ChatBubble side="left" label="Client" tone="orange" delay={0.05}>
                    Colis fragile Bastos → Mvan. <strong className="text-foreground">Combien cela coûte&nbsp;?</strong>
                  </ChatBubble>
                  <ChatBubble side="right" label="Livreur A" tone="muted" delay={0.12}>
                    Je le fais à <strong className="text-foreground">3&nbsp;200 FCFA</strong>, récupération sous 20 min.
                  </ChatBubble>
                  <ChatBubble side="right" label="Livreur B" tone="muted" delay={0.2}>
                    Offre : <strong className="text-foreground">2&nbsp;800 FCFA</strong>. On peut discuter.
                  </ChatBubble>
                  <ChatBubble side="left" label="Client" tone="orange" delay={0.28}>
                    J’accepte l’offre à 2&nbsp;800 FCFA. Mission assignée.
                  </ChatBubble>
                </div>
              </HoverGlowCard>
            </div>
          </div>
        </section>

        {/* ── Incidents & litiges ─────────────────────────────────────────── */}
        <section id="confiance" className="py-20 px-4 sm:px-6 lg:px-8 bg-background scroll-mt-16">
          <div className="max-w-7xl mx-auto">
            <motion.div
              className="text-center mb-14 max-w-3xl mx-auto"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-80px' }}
              transition={{ duration: 0.45 }}
            >
              <motion.div
                className="inline-flex"
                whileHover={{ scale: 1.05 }}
                transition={{ type: 'spring', stiffness: 400, damping: 18 }}
              >
                <Badge className="mb-4 bg-amber-100 text-amber-800 hover:bg-amber-200 cursor-default">
                  <motion.span
                    animate={{ y: [0, -2, 0] }}
                    transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 2.5 }}
                    className="inline-flex"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 mr-1.5" />
                  </motion.span>
                  Confiance & résolution
                </Badge>
              </motion.div>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
                Incidents opérationnels & litiges formels
              </h2>
              <p className="text-lg text-muted-foreground leading-relaxed">
                Une livraison peut rencontrer un imprévu sur la route, ou un désaccord après coup.
                TiiBnTick sépare clairement&nbsp;: l&apos;<strong className="text-foreground">incident</strong>{' '}
                (signalement terrain) et le <strong className="text-foreground">litige / dispute</strong>{' '}
                (réclamation médiée, preuves, délais SLA).
              </p>
            </motion.div>

            {/* Différence en 3 points */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-14">
              {[
                {
                  icon: AlertTriangle,
                  title: 'Incident = terrain',
                  text: 'Le livreur signale un problème en cours de mission : panne, perte GPS, colis abîmé, abandon forcé, retard trafic… L’objectif est de documenter et sécuriser la course.',
                  glow: 'bg-amber-400/25',
                },
                {
                  icon: Gavel,
                  title: 'Litige = réclamation',
                  text: 'Client ou freelancer ouvre une dispute formelle (colis perdu, retard, fraude, paiement…). Médiation, preuves, commentaires et possibilité de retrait.',
                  glow: 'bg-orange-400/25',
                },
                {
                  icon: Link2,
                  title: 'Traçabilité',
                  text: 'Timeline d’événements, pièces jointes (photos, fichiers), et ancrage blockchain pour l’intégrité des preuves et du journal d’incident.',
                  glow: 'bg-sky-400/25',
                },
              ].map((item, i) => (
                <HoverGlowCard
                  key={item.title}
                  glowClass={item.glow}
                  className="rounded-2xl border border-border bg-card shadow-sm hover:border-amber-300 hover:shadow-xl hover:shadow-amber-500/10 transition-colors"
                >
                  <motion.div
                    className="p-6 h-full"
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-60px' }}
                    transition={{ duration: 0.35, delay: i * 0.08 }}
                  >
                    <motion.div
                      className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center mb-4"
                      whileHover={{ rotate: [-6, 6, 0], scale: 1.12 }}
                      transition={{ duration: 0.35 }}
                    >
                      <item.icon className="w-6 h-6 text-amber-700" />
                    </motion.div>
                    <h3 className="text-lg font-semibold text-foreground mb-2 group-hover:text-amber-800 dark:group-hover:text-amber-300 transition-colors">
                      {item.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{item.text}</p>
                    <motion.div
                      className="mt-4 h-0.5 w-0 rounded-full bg-gradient-to-r from-amber-500 to-orange-400 group-hover:w-full transition-all duration-500"
                      aria-hidden
                    />
                  </motion.div>
                </HoverGlowCard>
              ))}
            </div>

            {/* Deux colonnes Incident vs Dispute */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 mb-14">
              <HoverGlowCard
                glowClass="bg-amber-400/30"
                className="rounded-2xl border-2 border-amber-200 dark:border-amber-900/50 bg-card shadow-sm hover:border-amber-400 hover:shadow-xl hover:shadow-amber-500/15 transition-colors"
              >
                <motion.article
                  initial={{ opacity: 0, x: -16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.4 }}
                >
                  <div className="bg-amber-50 dark:bg-amber-950/40 px-6 py-5 border-b border-amber-100 dark:border-amber-900/50">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <Badge className="bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-200">Incident</Badge>
                      <span className="text-xs font-medium text-amber-800 dark:text-amber-300">Signalé par le livreur · Go ou Freelancer</span>
                    </div>
                    <h3 className="text-2xl font-bold text-foreground group-hover:text-amber-900 dark:group-hover:text-amber-200 transition-colors">
                      Que se passe-t-il sur la route&nbsp;?
                    </h3>
                    <p className="text-sm text-muted-foreground mt-2">
                      Documenter l’imprévu sans attendre la fin de course.
                    </p>
                  </div>
                  <div className="p-6 space-y-5">
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Depuis le hub Support, le livreur rattache l’incident à une{' '}
                      <strong className="text-foreground">mission</strong>, précise le type, la description,
                      éventuellement la position GPS et les colis concernés.
                    </p>
                    <ol className="space-y-1">
                      <FlowStep tone="orange" delay={0.05} step="1" title="Détection" desc="Problème terrain : panne, GPS perdu, colis endommagé, hors ligne, etc." />
                      <FlowStep tone="orange" delay={0.1} step="2" title="Signalement" desc="Création d’un incident lié à la mission (plateforme Go ou Freelancer)." />
                      <FlowStep tone="orange" delay={0.15} step="3" title="Preuves & timeline" desc="Photos / fichiers joints ; journal d’événements ; suivi du statut." />
                      <FlowStep tone="orange" delay={0.2} step="4" title="Résolution / escalade" desc="Tentatives auto, SLA, escalade si besoin — jusqu’à clôture." />
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {[
                        'Perte GPS',
                        'Panne véhicule',
                        'Colis endommagé',
                        'Abandon en cours',
                        'Retard trafic',
                        'Fraude géoloc',
                      ].map((tag) => (
                        <motion.span
                          key={tag}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-amber-100/80 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 border border-amber-200/60 dark:border-amber-800 cursor-default"
                          whileHover={{ scale: 1.08, y: -2 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                        >
                          {tag}
                        </motion.span>
                      ))}
                    </div>
                    <motion.div
                      className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 p-4 text-sm border border-transparent hover:border-amber-200 dark:hover:border-amber-800 transition-colors"
                      whileHover={{ scale: 1.02 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                    >
                      <p className="font-semibold text-foreground mb-1 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-700" />
                        Qui peut ouvrir un incident&nbsp;?
                      </p>
                      <p className="text-muted-foreground">
                        Principalement le <strong className="text-foreground">livreur</strong> pendant ou autour
                        d’une mission active — pour ne pas confondre avec une réclamation client.
                      </p>
                    </motion.div>
                  </div>
                </motion.article>
              </HoverGlowCard>

              <HoverGlowCard
                glowClass="bg-orange-400/30"
                className="rounded-2xl border-2 border-orange-200 dark:border-orange-900/50 bg-card shadow-sm hover:border-orange-400 hover:shadow-xl hover:shadow-orange-500/15 transition-colors"
              >
                <motion.article
                  initial={{ opacity: 0, x: 16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.4 }}
                >
                  <div className="bg-orange-50 dark:bg-orange-950/40 px-6 py-5 border-b border-orange-100 dark:border-orange-900/50">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <Badge className="bg-orange-100 text-orange-900 dark:bg-orange-900 dark:text-orange-200">Litige / Dispute</Badge>
                      <span className="text-xs font-medium text-orange-800 dark:text-orange-300">Client ou Freelancer · médiation</span>
                    </div>
                    <h3 className="text-2xl font-bold text-foreground group-hover:text-orange-700 transition-colors">
                      Comment contester une livraison&nbsp;?
                    </h3>
                    <p className="text-sm text-muted-foreground mt-2">
                      Ouvrir une réclamation structurée avec cause, priorité et contrepartie.
                    </p>
                  </div>
                  <div className="p-6 space-y-5">
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Le demandeur (claimant) désigne le défendeur (livreur, plateforme ou agence),
                      rattache éventuellement une mission / un tracking, et décrit le litige.
                      Catégories&nbsp;: <strong className="text-foreground">MISSION_GO</strong> ou{' '}
                      <strong className="text-foreground">FREELANCER_CLAIM</strong>.
                    </p>
                    <ol className="space-y-1">
                      <FlowStep tone="orange" delay={0.05} step="1" title="Ouverture" desc="Cause (perdu, endommagé, retard, fraude, paiement…), description, priorité." />
                      <FlowStep tone="orange" delay={0.1} step="2" title="Preuves" desc="Upload de fichiers / photos ; vérification possible par médiateur." />
                      <FlowStep tone="orange" delay={0.15} step="3" title="Échanges" desc="Commentaires, délai de réponse SLA, investigation et résolution." />
                      <FlowStep tone="orange" delay={0.2} step="4" title="Clôture" desc="Résolution, ou retrait volontaire du litige par le demandeur." />
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {[
                        'Colis perdu',
                        'Endommagé',
                        'Retard',
                        'Non-livraison',
                        'Fraude',
                        'Paiement',
                      ].map((tag) => (
                        <motion.span
                          key={tag}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-orange-100/80 text-orange-900 dark:bg-orange-900/50 dark:text-orange-200 border border-orange-200/60 dark:border-orange-800 cursor-default"
                          whileHover={{ scale: 1.08, y: -2 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                        >
                          {tag}
                        </motion.span>
                      ))}
                    </div>
                    <motion.div
                      className="rounded-xl bg-orange-50/80 dark:bg-orange-950/30 p-4 text-sm border border-transparent hover:border-orange-200 dark:hover:border-orange-800 transition-colors"
                      whileHover={{ scale: 1.02 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                    >
                      <p className="font-semibold text-foreground mb-1 flex items-center gap-2">
                        <FileUp className="w-4 h-4 text-orange-600" />
                        Preuves & médiation
                      </p>
                      <p className="text-muted-foreground">
                        Chaque partie peut joindre des preuves. Un médiateur peut vérifier les pièces ;
                        les délais (réponse, investigation, résolution) sont suivis via le SLA.
                      </p>
                    </motion.div>
                  </div>
                </motion.article>
              </HoverGlowCard>
            </div>

            {/* Tableau comparatif incident vs litige */}
            <motion.div
              className="overflow-x-auto rounded-2xl border border-border shadow-sm hover:shadow-lg transition-shadow duration-300 mb-10"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4 }}
            >
              <table className="w-full text-sm text-left min-w-[640px]">
                <thead>
                  <tr className="bg-muted/60 border-b border-border">
                    <th className="px-4 py-3.5 font-semibold text-foreground w-[28%]">Critère</th>
                    <th className="px-4 py-3.5 font-semibold text-amber-900 dark:text-amber-300 w-[36%]">Incident</th>
                    <th className="px-4 py-3.5 font-semibold text-orange-800 dark:text-orange-300 w-[36%]">Litige (dispute)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {[
                    ['Moment', 'Pendant / autour de la mission', 'Après un problème non résolu ou contesté'],
                    ['Initiateur typique', 'Livreur (acteur terrain)', 'Client ou Freelancer (claimant)'],
                    ['Objet', 'Sécuriser la course & tracer l’imprévu', 'Trancher une réclamation entre parties'],
                    ['Contenu clé', 'Type opérationnel, GPS, colis touchés', 'Cause, priorité, défendeur, mission/tracking'],
                    ['Preuves', 'Pièces + timeline + blockchain incident', 'Preuves, commentaires, vérification médiateur'],
                    ['Issue', 'Résolu / clôturé / escaladé', 'Résolu, rejeté, ou retiré par le demandeur'],
                  ].map(([critere, incident, dispute], i) => (
                    <motion.tr
                      key={critere}
                      className="hover:bg-amber-50/50 dark:hover:bg-amber-950/20 transition-colors cursor-default"
                      initial={{ opacity: 0, x: -8 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.05, duration: 0.25 }}
                      whileHover={{ scale: 1.005 }}
                    >
                      <td className="px-4 py-3.5 font-medium text-foreground">{critere}</td>
                      <td className="px-4 py-3.5 text-muted-foreground hover:text-amber-900 dark:hover:text-amber-300 transition-colors">{incident}</td>
                      <td className="px-4 py-3.5 text-muted-foreground hover:text-orange-700 dark:hover:text-orange-300 transition-colors">{dispute}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </motion.div>

            {/* Parcours utilisateur illustré */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-10">
              <HoverGlowCard
                glowClass="bg-amber-400/20"
                className="rounded-2xl border border-border bg-card shadow-sm hover:border-amber-300 hover:shadow-lg transition-colors"
              >
                <div className="p-6 sm:p-8 space-y-4 text-sm">
                  <Badge className="bg-amber-100 text-amber-900">Exemple — Incident</Badge>
                  <ChatBubble side="left" label="Livreur" tone="muted" delay={0.05}>
                    Crevaison sur la route de Mvan. Colis intact, je signale un{' '}
                    <strong className="text-foreground">incident véhicule</strong>.
                  </ChatBubble>
                  <ChatBubble side="right" label="Plateforme" tone="orange" delay={0.15}>
                    Incident enregistré. Ajoutez une photo + position. Timeline mise à jour.
                  </ChatBubble>
                  <ChatBubble side="left" label="Livreur" tone="muted" delay={0.25}>
                    Preuve jointe. Je reprends la livraison dans 25 min.
                  </ChatBubble>
                </div>
              </HoverGlowCard>

              <HoverGlowCard
                glowClass="bg-orange-400/25"
                className="rounded-2xl border border-border bg-card shadow-sm hover:border-orange-300 hover:shadow-lg transition-colors"
              >
                <div className="p-6 sm:p-8 space-y-4 text-sm">
                  <Badge className="bg-orange-100 text-orange-800">Exemple — Litige</Badge>
                  <ChatBubble side="left" label="Client" tone="orange" delay={0.05}>
                    Colis reçu endommagé. J’ouvre un litige «{' '}
                    <strong className="text-foreground">colis endommagé</strong> » contre le livreur.
                  </ChatBubble>
                  <ChatBubble side="right" label="Médiation" tone="muted" delay={0.15}>
                    Déposez photos du colis et du bordereau. Délai de réponse SLA en cours.
                  </ChatBubble>
                  <ChatBubble side="left" label="Client" tone="orange" delay={0.25}>
                    Preuves envoyées. J’attends la décision / l’échange avec le livreur.
                  </ChatBubble>
                </div>
              </HoverGlowCard>
            </div>

            <motion.div
              className="flex flex-col sm:flex-row gap-3 justify-center"
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.15 }}
            >
              <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                <Button asChild className="bg-[#e67e22] hover:bg-[#d35400] text-white w-full sm:w-auto shadow-md hover:shadow-orange-500/30">
                  <Link href="/connexion">
                    Accéder au support (connexion)
                    <ArrowRight className="ml-2 w-4 h-4" />
                  </Link>
                </Button>
              </motion.div>
              <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                <Button asChild variant="outline" className="border-2 w-full sm:w-auto">
                  <a href="#asymetrie">Revoir Go vs Freelancer</a>
                </Button>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* Core Benefits */}
        <section id="solutions" className="py-20 px-4 sm:px-6 lg:px-8 bg-card scroll-mt-16">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-16">
              <Badge className="mb-4 bg-orange-100 text-orange-700 hover:bg-orange-200">
                Avantages
              </Badge>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
                Pourquoi rejoindre le réseau ?
              </h2>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
                Nous construisons l&apos;infrastructure qui transforme la logistique informelle en un métier d&apos;avenir structuré et respecté.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: Shield,
                  title: 'Profil Pro & Réputation',
                  text: 'Construisez votre crédibilité avec un profil vérifié, un historique de courses complet et des avis clients qui boostent vos opportunités.',
                  iconBg: 'bg-orange-100',
                  iconColor: 'text-orange-600',
                },
                {
                  icon: DollarSign,
                  title: 'Revenus Structurés',
                  text: 'Recevez vos paiements de manière sécurisée et instantanée. Suivez vos gains journaliers et hebdomadaires directement sur votre tableau de bord.',
                  iconBg: 'bg-orange-100',
                  iconColor: 'text-orange-600',
                },
                {
                  icon: Route,
                  title: 'Optimisation Trajets',
                  text: 'Notre algorithme intelligent optimise vos itinéraires pour réduire votre consommation de carburant et maximiser le nombre de livraisons.',
                  iconBg: 'bg-[#e67e22]',
                  iconColor: 'text-white',
                },
              ].map((b, i) => (
                <HoverGlowCard
                  key={b.title}
                  className="rounded-2xl border-2 border-border hover:border-orange-300 bg-card transition-colors hover:shadow-xl hover:shadow-orange-500/10"
                >
                  <motion.div
                    className="p-8 h-full"
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1, duration: 0.35 }}
                  >
                    <motion.div
                      className={`w-16 h-16 ${b.iconBg} rounded-2xl flex items-center justify-center mb-6`}
                      whileHover={{ rotate: 8, scale: 1.12 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 16 }}
                    >
                      <b.icon className={`w-8 h-8 ${b.iconColor}`} />
                    </motion.div>
                    <h3 className="text-xl font-semibold text-foreground mb-3 group-hover:text-orange-700 transition-colors">
                      {b.title}
                    </h3>
                    <p className="text-muted-foreground">{b.text}</p>
                  </motion.div>
                </HoverGlowCard>
              ))}
            </div>
          </div>
        </section>

        {/* Mission Management */}
        <section id="how-it-works" className="py-20 px-4 sm:px-6 lg:px-8 bg-background scroll-mt-16">
          <div id="resources" className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center scroll-mt-16">
            <div className="order-2 lg:order-1 relative h-[500px] rounded-2xl overflow-hidden shadow-2xl border-4 border-border">
              <img
                className="absolute inset-0 w-full h-full object-cover"
                alt="Carte logistique interactive montrant des itinéraires de livraison"
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuDHHF07Zqwr3BrbegQko8som8ruCwVVXt9GpagRdBjCtbleWc0pNv44XQQ1SWTGcrH68ODY2hUgrdHMk5mHs-jKdEb06cGpSiEncGC_llamGZihCJ_s4gKkYkUeHiVLah4L833UFiP7QaCXXoFqf2s9ZyIxRiBGfKDXT43WLlAktziREX-PoHho6kqGpGROtSayq7fcNDrQDQqtIoCSqztQN07qnE9L9eniH8ojT9YewNTQMpEipCiE"
              />
              <div className="absolute top-4 right-4 w-64 sm:w-72 bg-card/95 backdrop-blur-md p-4 sm:p-6 rounded-2xl shadow-xl border border-border">
                <div className="flex justify-between items-start mb-4">
                  <Badge className="bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-400 text-[10px] px-2 py-1">Mission Disponible</Badge>
                  <span className="text-orange-600 font-bold text-sm sm:text-base">2,500 FCFA</span>
                </div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Truck className="w-4 h-4 text-orange-600" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-foreground leading-tight">Colis Express</p>
                    <p className="text-[10px] text-muted-foreground">Distance: 3.2 km</p>
                  </div>
                </div>
                <Button asChild className="w-full bg-[#e67e22] hover:bg-[#d35400] text-white text-xs sm:text-sm font-semibold rounded-lg">
                  <Link href="/connexion">Accepter la mission</Link>
                </Button>
              </div>
            </div>
            <div className="order-1 lg:order-2 space-y-6">
              <Badge className="bg-primary/10 text-orange-700 dark:text-orange-400 hover:bg-primary/15">
                Gestion des missions
              </Badge>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
                Gestion intelligente des missions
              </h2>
              <p className="text-lg text-muted-foreground">
                En mode Go, le prix est affiché et les livreurs se déclarent partants. En mode Freelancer,
                vous comparez des devis et négociez si besoin — TiiBnTick vous connecte aux opportunités proches.
              </p>
              <ul className="space-y-5">
                <li className="flex items-start gap-4">
                  <div className="flex-shrink-0 w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-orange-600" />
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-foreground mb-1">Matching Intelligent</h4>
                    <p className="text-muted-foreground">Recevez des propositions adaptées à votre véhicule et votre position actuelle.</p>
                  </div>
                </li>
                <li className="flex items-start gap-4">
                  <div className="flex-shrink-0 w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                    <Navigation className="w-6 h-6 text-orange-600" />
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-foreground mb-1">Visibilité Temps Réel</h4>
                    <p className="text-muted-foreground">Suivez votre progression et informez vos clients instantanément de votre arrivée.</p>
                  </div>
                </li>
                <li className="flex items-start gap-4">
                  <div className="flex-shrink-0 w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                    <Shield className="w-6 h-6 text-orange-600" />
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-foreground mb-1">Paiement Garanti</h4>
                    <p className="text-muted-foreground">L&apos;argent est bloqué par la plateforme au début de la course et libéré à la livraison.</p>
                  </div>
                </li>
              </ul>
              <div className="pt-4">
                <a href="#asymetrie" className="text-orange-600 font-semibold flex items-center gap-2 hover:translate-x-1 transition-transform hover:text-orange-700">
                  Comprendre l&apos;asymétrie d&apos;information
                  <ArrowRight className="w-5 h-5" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* CTA Banner */}
        <section id="tarifs" className="py-12 sm:py-20 px-4 sm:px-6 lg:px-8 bg-card scroll-mt-16">
          <div className="max-w-4xl mx-auto">
            <div className="bg-[#e67e22] border-0 text-white text-center p-6 sm:p-8 md:p-12 rounded-2xl">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                Prêt à rejoindre la révolution logistique ?
              </h2>
              <p className="text-orange-50 text-base sm:text-lg mb-8 max-w-2xl mx-auto">
                Rejoignez une communauté de milliers d&apos;utilisateurs et transformez la façon dont nous échangeons des biens.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
                <Button
                  asChild
                  size="lg"
                  className="bg-card text-orange-600 hover:bg-primary/10 text-base sm:text-lg px-6 sm:px-8 py-4 sm:py-6 rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all w-full sm:w-auto"
                >
                  <Link href="/inscription?role=freelancer">
                    Commencer maintenant
                    <ArrowRight className="ml-2 w-5 h-5" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-2 border-white bg-white/20 text-white hover:bg-card hover:text-[#e67e22] text-base sm:text-lg px-6 sm:px-8 py-4 sm:py-6 rounded-xl font-semibold w-full sm:w-auto backdrop-blur-sm"
                >
                  <a href="#tarifs">Consulter les tarifs</a>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-auto bg-slate-900 text-white py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
            {/* Brand */}
            <div>
              <Link href="/" className="flex items-center gap-2 mb-4">
                <div className="w-10 h-10 bg-[#e67e22] rounded-xl flex items-center justify-center shadow-lg">
                  <Package className="w-6 h-6 text-white" />
                </div>
                <span className="text-2xl font-bold text-white">TiiB<span className="text-orange-400">n</span>Tick</span>
              </Link>
              <p className="text-slate-400 text-sm leading-relaxed">
                La solution simple et fiable pour tous vos envois de colis au Cameroun. Connectant les quartiers et les villages.
              </p>
              {/* Social Links */}
              <div className="mt-5">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Suivez-nous</p>
                <div className="flex gap-3">
                  <a
                    href="https://www.facebook.com/YowyobInc"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="TiiBnTick sur Facebook"
                    className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:bg-orange-500 hover:text-white transition-all hover:scale-110 hover:shadow-lg hover:shadow-orange-500/30"
                  >
                    {/* Facebook icon */}
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                  </a>
                  <a
                    href="https://twitter.com/yowyob"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="TiiBnTick sur Twitter / X"
                    className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:bg-orange-500 hover:text-white transition-all hover:scale-110 hover:shadow-lg hover:shadow-orange-500/30"
                  >
                    {/* X/Twitter icon */}
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                  </a>
                  <a
                    href="https://www.instagram.com/yowyob"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="TiiBnTick sur Instagram"
                    className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:bg-orange-500 hover:text-white transition-all hover:scale-110 hover:shadow-lg hover:shadow-orange-500/30"
                  >
                    {/* Instagram icon */}
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>
                  </a>
                </div>
              </div>
            </div>

            {/* Navigation */}
            <div>
              <h4 className="font-semibold mb-4 text-white">Navigation</h4>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><Link href="/expedition/user" className="hover:text-orange-400 transition-colors">Envoyer un colis</Link></li>
                <li><a href="#asymetrie" className="hover:text-orange-400 transition-colors">Asymétrie Go / Freelancer</a></li>
                <li><a href="#confiance" className="hover:text-orange-400 transition-colors">Incidents & litiges</a></li>
                <li><a href="#how-it-works" className="hover:text-orange-400 transition-colors">Comment ça marche</a></li>
                <li><Link href="/TiiBnTick-Freelancer-landing" className="hover:text-orange-400 transition-colors font-bold text-orange-400">Espace PRO</Link></li>
                <li><Link href="/connexion" className="hover:text-orange-400 transition-colors">Suivre un colis</Link></li>
              </ul>
            </div>

            {/* Légal */}
            <div>
              <h4 className="font-semibold mb-4 text-white">Légal</h4>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><Link href="/legal/mentions-legales" className="hover:text-orange-400 transition-colors">Mentions Légales</Link></li>
                <li><Link href="/legal/cgu" className="hover:text-orange-400 transition-colors">Conditions d&apos;Utilisation</Link></li>
                <li><Link href="/legal/privacy" className="hover:text-orange-400 transition-colors">Politique de Confidentialité</Link></li>
                <li><Link href="/legal/cookies" className="hover:text-orange-400 transition-colors">Politique de Cookies</Link></li>
              </ul>
            </div>

            {/* Contact */}
            <div>
              <h4 className="font-semibold mb-4 text-white">Contact</h4>
              <ul className="space-y-3 text-sm text-slate-400">
                <li className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-orange-400 flex-shrink-0" />
                  <span>Douala, Cameroun</span>
                </li>
                <li className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-orange-400 flex-shrink-0" />
                  <a href="mailto:contact@tiibntick.com" className="hover:text-orange-400 transition-colors">contact@tiibntick.com</a>
                </li>
                <li className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-orange-400 flex-shrink-0" />
                  <span>+237 6XX XXX XXX</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="border-t border-slate-800 pt-8 flex flex-col items-center gap-4 text-center">
            <p className="text-sm text-slate-400">
              &copy; 2026 TiiBnTick — Un système Yowyob Inc. Ltd. Tous droits réservés.
            </p>
            <div className="flex gap-4 text-xs text-slate-500">
              <Link href="/legal/privacy" className="hover:text-orange-400 transition-colors">Confidentialité</Link>
              <Link href="/legal/cookies" className="hover:text-orange-400 transition-colors">Cookies</Link>
              <Link href="/legal/cgu" className="hover:text-orange-400 transition-colors">CGU</Link>
            </div>
          </div>
        </div>
      </footer>


    </div>
  );
}