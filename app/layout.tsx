import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { SessionProvider } from "@/components/SessionProvider";
import { authOptions } from "@/lib/auth";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "Miller Family PA",
  description: "Personal assistant for the Miller family",
  icons: { icon: "/favicon.ico" },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  return (
    <html lang="en" className="dark">
      <body className="bg-surface-0 text-zinc-200 antialiased">
        <SessionProvider session={session}>
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
