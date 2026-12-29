import type { DatabaseSync } from "node:sqlite";
import type { NoticeTopic, WorkspaceNotice } from "../settings/notification-preferences";

const messages: Record<string, { topic: NoticeTopic; title: string }> = {
  "Password sign-in": { topic: "security", title: "Password sign-in" },
  "Password changed": { topic: "security", title: "Password changed" },
  "Password reset": { topic: "security", title: "Password reset" },
  "Authenticator code checked": { topic: "security", title: "Authenticator code checked" },
  "Backup code checked": { topic: "security", title: "Backup code checked" },
  "Recovery codes replaced": { topic: "security", title: "Recovery codes replaced" },
  "Two-factor authentication enabled": { topic: "security", title: "Two-factor authentication enabled" },
  "Two-factor authentication disabled": { topic: "security", title: "Two-factor authentication disabled" },
  "Device session revoked": { topic: "security", title: "A device was signed out" },
  "Other device sessions revoked": { topic: "security", title: "Other devices were signed out" },
  "Email verified": { topic: "account", title: "Email verified" },
  "Email changed": { topic: "account", title: "Account email changed" },
  "Account profile updated": { topic: "account", title: "Account profile updated" },
};

export function initializeNotificationTables(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_notification_preferences (
      userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      preference TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (userId, preference)
    );
    CREATE TABLE IF NOT EXISTS usebydev_notification_dismissals (
      userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      noticeId TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      PRIMARY KEY (userId, noticeId)
    )
  `);
}

function recentNotifications(database: DatabaseSync, userId: string, owner: boolean) {
  const actions = Object.keys(messages);
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const rows = database.prepare(`
    SELECT id, action, outcome, createdAt FROM usebydev_account_audit
    WHERE userId = ? AND createdAt >= ? AND action IN (${actions.map(() => "?").join(",")})
    ORDER BY createdAt DESC, id DESC LIMIT 60
  `).all(userId, since, ...actions);
  const events: { time: string; notice: WorkspaceNotice }[] = rows.map(({ id, action, outcome, createdAt }) => {
    const { topic, title } = messages[String(action)];
    const time = String(createdAt);
    return {
      time,
      notice: {
        id: `account-${id}`, topic, createdAt: time,
        title: outcome === "failed" ? (action === "Password sign-in" ? "Failed sign-in attempt" : `${title} attempt failed`) : title,
        detail: time,
      },
    };
  });
  const replies = database.prepare(`
    SELECT message.id, message.createdAt, ticket.id AS ticketId, ticket.subject
    FROM usebydev_support_message AS message JOIN usebydev_support_ticket AS ticket ON ticket.id = message.ticketId
    WHERE ticket.userId = ? AND message.author = 'team' AND message.createdAt >= ?
    ORDER BY message.createdAt DESC, message.id DESC LIMIT 60
  `).all(userId, since);
  for (const { id, createdAt, ticketId, subject } of replies) {
    events.push({ time: String(createdAt), notice: {
      id: `support-reply-${id}-${createdAt}`, topic: "team", title: "Support replied",
      detail: String(subject), createdAt: String(createdAt), ticketId: String(ticketId),
    } });
  }
  if (owner) {
    // The Studio schema is lazy. An account without any releases may not have this view yet.
    if (database.prepare("SELECT 1 FROM sqlite_master WHERE type='view' AND name='deployment_alerts'").get()) {
      const outstanding = database.prepare(`SELECT id,at,reason FROM deployment_alerts
        WHERE at>=? ORDER BY at DESC LIMIT 20`).all(Date.parse(since));
      for (const row of outstanding) {
        const time = new Date(Number(row.at)).toISOString();
        events.push({ time, notice: {
          id: "deployment-" + row.id, topic: "projects", createdAt: time,
          title: row.reason === "health" ? "A live site failed repeated checks" : "A deployment needs attention",
          detail: "Open Admin → Deployments to review the release.",
        } });
      }
    }
    const incoming = database.prepare(`
      SELECT m.id, m.createdAt, m.ticketId, t.subject, m.requestId = t.id AS firstMessage
      FROM usebydev_support_message m JOIN usebydev_support_ticket t ON t.id = m.ticketId
      WHERE m.author = 'customer' AND t.userId <> ? AND m.createdAt >= ?
      ORDER BY m.createdAt DESC, m.id DESC LIMIT 60
    `).all(userId, since);
    for (const row of incoming) {
      const time = String(row.createdAt);
      events.push({ time, notice: {
        id: `support-incoming-${row.id}-${time}`, topic: "team", createdAt: time,
        title: row.firstMessage ? "New support ticket" : "Customer replied",
        detail: String(row.subject), ticketId: String(row.ticketId),
      } });
    }
  }
  return events.sort((a, b) => b.time.localeCompare(a.time)).slice(0, 60).map(({ notice }) => notice);
}

export function listAccountNotices(database: DatabaseSync, userId: string, owner = false) {
  const dismissed = database.prepare("SELECT noticeId FROM usebydev_notification_dismissals WHERE userId = ?").all(userId);
  const hidden = new Set(dismissed.map(({ noticeId }) => String(noticeId)));
  return recentNotifications(database, userId, owner).filter((notice) => !hidden.has(notice.id));
}

export function dismissAccountNotice(database: DatabaseSync, userId: string, id: string, owner = false) {
  if (!recentNotifications(database, userId, owner).some((notice) => notice.id === id)) return;
  database.prepare("DELETE FROM usebydev_notification_dismissals WHERE userId = ? AND createdAt < ?")
    .run(userId, new Date(Date.now() - 30 * 86400000).toISOString());
  database.prepare("INSERT OR IGNORE INTO usebydev_notification_dismissals (userId, noticeId, createdAt) VALUES (?, ?, ?)")
    .run(userId, id, new Date().toISOString());
}
