import './globals.css'   //equivalent to index.css
import { AuthProvider } from '@/context/AuthContext'   //@ means src/

export const metadata = {
  title: 'TravelMate — Plan beautifully',
  description: 'An AI-powered companion for thoughtful, personal travel.',
}
//Next.js automatically generates <title>TravelMate — Plan beautifully</title> and metadata tag

export default function RootLayout({ children, modal }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          {children}
          {modal}
        </AuthProvider>
      </body>
    </html>
  )
}

// Suppose the current page is
// app/about/page.jsx

// Thenn children is literally
//
// <AboutPage />

//So children changes depending on the current route.