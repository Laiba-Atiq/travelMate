'use client'

import { useRouter } from 'next/navigation'
import { AuthModal } from '@/features/auth/components/AuthModal'

export default function InterceptedLoginModal() {
  const router = useRouter()
  return <AuthModal mode="login" onClose={() => router.back()} />
}
