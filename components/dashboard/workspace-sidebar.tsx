'use client'

import { Sidebar } from '@/components/dashboard/sidebar'
import { useGraph } from '@/hooks/use-graph'

export function WorkspaceSidebar() {
  const { isFullscreen } = useGraph()
  return <Sidebar collapsed={isFullscreen} />
}
