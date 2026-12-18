'use client'

import { motion } from 'framer-motion'

import { EASE } from '@/components/motion/primitives'

/**
 * Transition entre routes : un léger glissement (sans passer par la transparence, pour que la première image du
 * serveur reste lisible avant que le JavaScript ne soit chargé).
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ y: 12 }} animate={{ y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
      {children}
    </motion.div>
  )
}
