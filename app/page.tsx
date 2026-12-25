import React from 'react'
import HeroSection from '@/components/hero-section'
import Features from '@/components/features'
import ContentSection from '@/components/content'
import FooterSection from '@/components/footer'
import Pricing from '@/components/pricing'

export default function Page() {
  return (
    <div className="rc-page">
      <HeroSection />
      <div className="rc-page-body">
        <Features />
        <ContentSection />
        <Pricing />
        <FooterSection />
      </div>
    </div>
  )
}
