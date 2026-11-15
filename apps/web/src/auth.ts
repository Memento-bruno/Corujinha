import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { env, isDemoMode, userIdForEmail } from "@/lib/server/env";

/**
 * Auth.js v5 com APENAS o provedor Google.
 * Regra crítica: o login só é aceito se o e-mail (verificado pelo Google) for exatamente
 * ALLOWED_USER_EMAIL_1 ou ALLOWED_USER_EMAIL_2. Qualquer outra conta é recusada no callback signIn.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  // Sem AUTH_SECRET o Auth.js não sobe; no modo demo (só no PC) usamos um segredo descartável.
  // Publicado, nunca: esse texto está no código público e serviria para forjar uma sessão.
  // Sem AUTH_SECRET na Vercel o app fica trancado, e um segredo aleatório (que ninguém conhece) evita erro 500.
  secret: env.authSecret ?? (isDemoMode() ? "corujinha-demo-mode-no-login" : crypto.randomUUID() + crypto.randomUUID()),
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  providers: [
    Google({
      clientId: env.googleClientId,
      clientSecret: env.googleClientSecret,
      authorization: { params: { prompt: "select_account", scope: "openid email profile" } },
    }),
  ],
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return false;
      if (!profile?.email || profile.email_verified !== true) return false;
      return userIdForEmail(profile.email) !== null;
    },
    async jwt({ token, profile, account }) {
      if (profile?.email) token.userId = userIdForEmail(profile.email) ?? undefined;
      // Hora do último login com o Google: "Esqueci a senha" da aba Ações só vale logo depois dele.
      if (account) token.signedInAt = Math.floor(Date.now() / 1000);
      return token;
    },
    async session({ session, token }) {
      // Revalida a cada requisição: se o e-mail sair da lista do .env, a sessão perde o acesso.
      const userId = userIdForEmail(session.user?.email);
      if (session.user) (session.user as { userId?: string }).userId = userId ?? undefined;
      (session as { signedInAt?: number }).signedInAt = typeof token.signedInAt === "number" ? token.signedInAt : undefined;
      return session;
    },
  },
});
