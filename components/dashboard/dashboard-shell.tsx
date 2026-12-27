'use client';

import { ReactNode } from 'react';

interface DashboardShellProps {
    children: ReactNode;
}

export function DashboardShell({ children }: DashboardShellProps) {
    return (
        <div className="flex h-dvh w-full flex-col overflow-hidden bg-white text-[#0a0a0a] font-sans lg:flex-row">
            {children}
        </div>
    );
}
