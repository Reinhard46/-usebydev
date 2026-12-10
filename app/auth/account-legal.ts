import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import type { TermsAcceptance } from "../settings/legal-data";
import { publishedLegalDocuments } from "../settings/legal-documents.server";

export function initialiseLegal(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_terms_acceptance (
      userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      digest TEXT NOT NULL,
      version TEXT NOT NULL,
      acceptedAt TEXT NOT NULL,
      PRIMARY KEY (userId, digest)
    );
  `);
}

export function accountLegal(database: DatabaseSync) {
  function acceptance(userId: string, digest?: string): TermsAcceptance {
    if (!digest) return { digest: null, acceptedAt: null };
    const row = database.prepare("SELECT acceptedAt FROM usebydev_terms_acceptance WHERE userId = ? AND digest = ?")
      .get(userId, digest);
    return { digest, acceptedAt: typeof row?.acceptedAt === "string" ? row.acceptedAt : null };
  }

  return {
    id: "usebydev-legal",
    endpoints: {
      readTermsAcceptance: createAuthEndpoint("/workspace-legal/terms", {
        method: "GET", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        ctx.setHeader("Cache-Control", "private, no-store");
        return ctx.json(acceptance(ctx.context.session.user.id, publishedLegalDocuments().terms?.digest));
      }),
      acceptCurrentTerms: createAuthEndpoint("/workspace-legal/terms", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const terms = publishedLegalDocuments().terms;
        if (!terms || ctx.body?.digest !== terms.digest) {
          throw new APIError("CONFLICT", { message: "The current Terms of Service are unavailable or have changed. Reload the documents and review them again." });
        }
        const userId = ctx.context.session.user.id;
        database.prepare(`
          INSERT INTO usebydev_terms_acceptance (userId, digest, version, acceptedAt) VALUES (?, ?, ?, ?)
          ON CONFLICT (userId, digest) DO NOTHING
        `).run(userId, terms.digest, terms.version, new Date().toISOString());
        ctx.setHeader("Cache-Control", "private, no-store");
        return ctx.json(acceptance(userId, terms.digest));
      }),
    },
  } satisfies BetterAuthPlugin;
}
