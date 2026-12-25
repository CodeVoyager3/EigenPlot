import React from 'react'
import { cn } from '@/lib/utils'
import { FlipText } from '@/components/block/flip-text'

export const EIGEN_MARK_PATHS = {
  bars: 'M4 8 H9 V56 H4 Z M13 8 H20 V56 H13 Z',
  letter:
    'M24 8 H60 L53 19 H35 V26.5 H52 L47 37.5 H35 V45 H53 L60 56 H24 Z',
} as const

export const EigenMark = React.forwardRef<
  SVGSVGElement,
  React.SVGProps<SVGSVGElement>
>(({ className, ...props }, ref) => (
  <svg
    ref={ref}
    viewBox="0 0 64 64"
    fill="currentColor"
    xmlns="http://www.w3.org/2000/svg"
    className={cn('shrink-0', className)}
    {...props}
  >
    <path d={EIGEN_MARK_PATHS.bars} />
    <path d={EIGEN_MARK_PATHS.letter} />
  </svg>
))
EigenMark.displayName = 'EigenMark'

export const Logo = ({
  className,
}: {
  className?: string
  uniColor?: boolean
}) => {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2.5 select-none text-black dark:text-white',
        className
      )}
    >
      <EigenMark className="size-7" aria-hidden="true" />
      <FlipText className="text-base font-bold tracking-[0.12em] text-current">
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
    <EigenMark
      aria-label="EigenPlot"
      className={cn('size-7 text-black dark:text-white', className)}
    />
  )
}

export const LogoStroke = ({ className }: { className?: string }) => {
  return (
    <EigenMark
      aria-hidden="true"
      className={cn('size-7 text-black/40 dark:text-white/40', className)}
    />
  )
}
