'use client'

import { useRouter } from 'next/navigation'
import { AuthModal } from '@/features/auth/components/AuthModal'

export default function RegisterPage() {
  const router = useRouter()
  return (
    <main className="grid min-h-screen place-items-center bg-[#ece3d6] p-5">
      <AuthModal mode="signup" onClose={() => router.push('/')} />
    </main>
  )
}
