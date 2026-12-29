import Features from '@/components/features'
import FooterSection from '@/components/footer'
import HeroSection from '@/components/hero-section'
import { LiveExamples } from '@/components/landing/live-examples'
import Pricing from '@/components/pricing'

export default function Page() {
  return (
    <div className="rc-page">
      <main>
        <HeroSection />
        <div className="rc-page-body">
          <LiveExamples />
          <Features />
          <Pricing />
        </div>
      </main>
      <FooterSection />
    </div>
  )
}
