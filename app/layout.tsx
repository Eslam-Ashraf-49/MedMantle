import type { Metadata } from 'next'
import './globals.css'
export const metadata: Metadata = {
  title: 'وَصل | إدارة العيادات',
  description: 'إدارة المواعيد والباقات ومتابعة المرضى واشتراكات العيادات',
  icons: { icon: '/favicon.svg' },
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  )
}
