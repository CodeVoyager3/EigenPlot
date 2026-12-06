"use client"

import { ReactNode, useId, useMemo, useState } from "react"
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react"
import useMeasure from "react-use-measure"

import { cn } from "@/lib/utils"

type Tab = {
  id: number
  label: string
  content: ReactNode
}

interface OgImageSectionProps {
  tabs: Tab[]
  className?: string
  /** Outer container radius (e.g. `rounded-lg`) */
  rounded?: string
  /** Inner tab/bubble radius — should be outer radius minus container padding (~3px) */
  roundedInner?: string
  onChange?: () => void
}

function DirectionAwareTabs({
  tabs,
  className,
  rounded,
  roundedInner,
  onChange,
}: OgImageSectionProps) {
  const [activeTab, setActiveTab] = useState(0)
  const [direction, setDirection] = useState(0)
  const [isAnimating, setIsAnimating] = useState(false)
  const [ref, bounds] = useMeasure()
  const reduceMotion = useReducedMotion() ?? false
  const baseId = useId()

  const content = useMemo(() => {
    const activeTabContent = tabs.find((tab) => tab.id === activeTab)?.content
    return activeTabContent || null
  }, [activeTab, tabs])

  const handleTabClick = (newTabId: number) => {
    if (newTabId !== activeTab && !isAnimating) {
      const newDirection = newTabId > activeTab ? 1 : -1
      setDirection(newDirection)
      setActiveTab(newTabId)
      onChange ? onChange() : null
    }
  }

  const variants = {
    initial: (direction: number) =>
      reduceMotion
        ? { opacity: 0 }
        : {
            x: 160 * direction,
            opacity: 0,
            filter: "blur(4px)",
          },
    active: {
      x: 0,
      opacity: 1,
      filter: "blur(0px)",
    },
    exit: (direction: number) =>
      reduceMotion
        ? { opacity: 0 }
        : {
            x: -160 * direction,
            opacity: 0,
            filter: "blur(4px)",
          },
  }

  return (
    <div className="flex w-full flex-col items-center">
      <div
        role="tablist"
        aria-label="Capabilities"
        className={cn(
          "flex flex-wrap items-center justify-center gap-1 rounded-full border border-border bg-muted/80 p-1 backdrop-blur-sm",
          className,
          rounded
        )}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              id={`${baseId}-tab-${tab.id}`}
              role="tab"
              type="button"
              aria-selected={isActive}
              aria-controls={`${baseId}-panel-${tab.id}`}
              onClick={() => handleTabClick(tab.id)}
              className={cn(
                "relative flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:text-sm",
                isActive
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
                rounded ? roundedInner : undefined
              )}
              style={{ WebkitTapHighlightColor: "transparent" }}
            >
              {isActive && (
                <motion.span
                  layoutId={`${baseId}-bubble`}
                  className={cn(
                    "absolute inset-0 -z-0 border border-border/60 bg-background shadow-sm",
                    rounded ? roundedInner : "rounded-full"
                  )}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { type: "spring", bounce: 0.16, duration: 0.36 }
                  }
                />
              )}

              <span className="relative z-10">{tab.label}</span>
            </button>
          )
        })}
      </div>
      <MotionConfig
        transition={
          reduceMotion
            ? { duration: 0 }
            : { duration: 0.35, type: "spring", bounce: 0.16 }
        }
      >
        <motion.div
          className="relative mx-auto h-full w-full overflow-hidden"
          initial={false}
          animate={{ height: bounds.height || "auto" }}
        >
          <div className="p-1" ref={ref}>
            <AnimatePresence
              custom={direction}
              mode="popLayout"
              onExitComplete={() => setIsAnimating(false)}
            >
              <motion.div
                key={activeTab}
                id={`${baseId}-panel-${activeTab}`}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-${activeTab}`}
                variants={variants}
                initial="initial"
                animate="active"
                exit="exit"
                custom={direction}
                onAnimationStart={() => setIsAnimating(true)}
                onAnimationComplete={() => setIsAnimating(false)}
              >
                {content}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </MotionConfig>
    </div>
  )
}
export { DirectionAwareTabs }
