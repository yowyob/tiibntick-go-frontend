'use client'

import { User as UserIcon } from 'lucide-react'
import { useProfilePhoto } from '@/context/ProfilePhotoContext'

/**
 * Pastille ronde de l'utilisateur connecté : sa photo si elle existe, l'icône par défaut sinon.
 * `className` règle la taille (ex. « w-10 h-10 ») ; l'icône s'adapte.
 */
export default function UserAvatar({ className = 'w-10 h-10', iconClassName = 'w-1/2 h-1/2' }: { className?: string; iconClassName?: string }) {
  const { url } = useProfilePhoto()
  return (
    <div className={`${className} shrink-0 overflow-hidden rounded-full bg-primary flex items-center justify-center`}>
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt="" className="h-full w-full object-cover" />
        : <UserIcon className={`${iconClassName} text-white`} aria-hidden="true" />}
    </div>
  )
}
