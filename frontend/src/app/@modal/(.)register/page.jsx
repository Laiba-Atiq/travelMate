'use client'

import { useRouter } from 'next/navigation'
import { AuthModal } from '@/features/auth/components/AuthModal'

export default function InterceptedRegisterModal() {
  const router = useRouter()
  return <AuthModal mode="signup" onClose={() => router.back()} />
}
