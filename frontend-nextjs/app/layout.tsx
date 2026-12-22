import { DM_Sans } from "next/font/google"
import { Suspense } from "react"

import "./globals.css"
import { TooltipProvider } from "@/components/ui/tooltip"
import { QueryProvider } from "@/components/query-provider"
import { AnchoredToastProvider, ToastProvider } from "@/components/ui/toast"
import { cn } from "@/lib/utils"
import { SessionMonitor } from "@/features/session/components/session-monitor"
import { SessionNotice } from "@/features/session/components/session-notice"

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" })

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="pt-br"
      className={cn("antialiased", "font-sans", dmSans.variable)}
    >
      <body className="relative">
        <TooltipProvider>
          <QueryProvider>
            <ToastProvider position="top-center">
              <AnchoredToastProvider>
                <SessionMonitor />
                <Suspense fallback={null}>
                  <SessionNotice />
                </Suspense>
                <div className="relative isolate min-h-svh">{children}</div>
              </AnchoredToastProvider>
            </ToastProvider>
          </QueryProvider>
        </TooltipProvider>
      </body>
    </html>
  )
}
