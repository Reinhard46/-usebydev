import { contactEndpoints, initialiseContacts } from "./legal-contact";
import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import type { TermsAcceptance } from "../settings/legal-data";
import { publishedLegalDocuments } from "../settings/legal-documents.server";

export function initialiseLegal(database: DatabaseSync) {
  initialiseContacts(database);
  database.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_terms_versions (
      digest TEXT PRIMARY KEY,
      version TEXT NOT NULL,
      document TEXT NOT NULL
    );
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
  function reviewedAccount(userId: string, expected?: string | null) {
    if (!userId || expected !== userId) {
      throw new APIError("FORBIDDEN", { message: "Check your sign-in and review the terms again." });
    }
    return userId;
  }

  function acceptance(userId: string, digest?: string): TermsAcceptance {
    if (!digest) return { accountId: userId, digest: null, acceptedAt: null };
    const row = database.prepare("SELECT acceptedAt FROM usebydev_terms_acceptance WHERE userId = ? AND digest = ?")
      .get(userId, digest);
    return { accountId: userId, digest, acceptedAt: typeof row?.acceptedAt === "string" ? row.acceptedAt : null };
  }

  return {
    id: "usebydev-legal",
    endpoints: {
      ...contactEndpoints(database),
      readTermsAcceptance: createAuthEndpoint("/workspace-legal/terms", {
        method: "GET", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        ctx.setHeader("Cache-Control", "private, no-store");
        const userId = reviewedAccount(ctx.context.session.user.id, ctx.headers?.get("x-legal-account"));
        return ctx.json(acceptance(userId, publishedLegalDocuments().terms?.digest));
      }),
      acceptCurrentTerms: createAuthEndpoint("/workspace-legal/terms", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const userId = reviewedAccount(ctx.context.session.user.id, ctx.headers?.get("x-legal-account"));
        const terms = publishedLegalDocuments().terms;
        if (!terms || ctx.body?.digest !== terms.digest) {
          throw new APIError("CONFLICT", { message: "The current Terms of Service are unavailable or have changed. Reload the documents and review them again." });
        }
        database.prepare(`
          INSERT INTO usebydev_terms_versions (digest, version, document) VALUES (?, ?, ?)
          ON CONFLICT (digest) DO NOTHING
        `).run(terms.digest, terms.version, terms.text);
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
