import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SignUp } from '@clerk/nextjs'
import { Logo } from '@/components/logo'

export default async function SignupPage() {
  const { userId } = await auth()
  if (userId) {
    redirect('/dashboard')
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#0a0a0a]">
      <header className="flex h-16 items-center justify-between border-b border-[#e5e8ef] px-6 sm:px-10">
        <Link href="/" aria-label="EigenPlot Home">
          <Logo />
        </Link>
        <Link
          href="/"
          className="text-xs font-medium text-[#4b5563] transition-colors hover:text-[#0a0a0a]"
        >
          Back to home →
        </Link>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        <SignUp
          routing="path"
          path="/signup"
          signInUrl="/login"
          fallbackRedirectUrl="/dashboard"
          appearance={{
            variables: {
              colorPrimary: '#0a0a0a',
              colorText: '#0a0a0a',
              colorTextSecondary: '#4b5563',
              colorBackground: '#ffffff',
              colorInputBackground: '#ffffff',
              colorInputText: '#0a0a0a',
              borderRadius: '0.5rem',
            },
            elements: {
              cardBox: 'shadow-none border border-[#e5e8ef] rounded-lg',
              card: 'shadow-none bg-white',
              formButtonPrimary:
                'bg-[#0a0a0a] hover:bg-[#3b588c] text-white shadow-none rounded-full',
              socialButtonsBlockButton:
                'border-[#e5e8ef] hover:bg-[#f7f9fc] text-[#0a0a0a]',
              formFieldInput:
                'border-[#e5e8ef] focus:border-[#3b588c] focus:ring-[#3b588c]/20',
              footerActionLink: 'text-[#3b588c] hover:text-[#0a0a0a]',
            },
          }}
        />
      </main>
    </div>
  )
}
