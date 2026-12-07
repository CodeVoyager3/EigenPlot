import Image from 'next/image'
import { cn } from '@/lib/utils'
import { FlipText } from '@/components/block/flip-text'

export const Logo = ({
  className,
}: {
  className?: string
  uniColor?: boolean
}) => {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <Image
        src="/logo.png"
        alt="EigenPlot logo"
        width={32}
        height={32}
        className="size-8 shrink-0 rounded-lg object-contain"
        priority
      />
      <FlipText className="text-base font-bold tracking-wider text-foreground">
        EIGENPLOT
      </FlipText>
    </span>
  )
}

export const LogoIcon = ({
  className,
}: {
  className?: string
  uniColor?: boolean
}) => {
  return (
    <Image
      src="/logo.png"
      alt="EigenPlot"
      width={32}
      height={32}
      className={cn('size-8 shrink-0 rounded-lg object-contain', className)}
      priority
    />
  )
}

export const LogoStroke = ({ className }: { className?: string }) => {
  return (
    <svg
      className={cn('size-7 w-auto', className)}
      viewBox="0 0 100 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M0 20C10 5 15 5 25 20C35 35 40 35 50 20C60 5 65 5 75 20C85 35 90 35 100 20"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.3"
        fill="none"
      />
    </svg>
  )
}
