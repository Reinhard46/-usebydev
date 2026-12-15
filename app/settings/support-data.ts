export const supportSubjectLimit = 200;
export const supportMessageLimit = 8000;
export const supportProjectIdLimit = 180;
export const supportProjectNameLimit = 200;

export type SupportProject = { id: string; name: string };
export type SupportTicket = {
  id: string;
  subject: string;
  project: SupportProject | null;
  waitingOn: "team" | "customer";
  updatedAt: string;
  resolvedAt: string | null;
};
export type TeamSupportTicket = SupportTicket & { requester: string };
export type SupportMessage = {
  id: number;
  author: "customer" | "team";
  body: string;
  createdAt: string;
};
export type SupportThread = {
  accountId: string;
  ticket: SupportTicket;
  messages: SupportMessage[];
  asTeam: boolean;
  older: boolean;
  newer: boolean;
  previousSubmission?: boolean;
};
export type SupportInbox = {
  accountId: string;
  tickets: SupportTicket[];
  more: boolean;
  teamTickets?: TeamSupportTicket[];
  teamMore?: boolean;
  version?: string;
};

export const supportTicketIdPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function validTicket(row: SupportTicket | null): row is SupportTicket {
  return !!row && typeof row.id === "string" && supportTicketIdPattern.test(row.id)
    && typeof row.subject === "string" && !!row.subject.trim() && typeof row.updatedAt === "string"
    && (row.waitingOn === "customer" || row.waitingOn === "team")
    && (row.resolvedAt == null || typeof row.resolvedAt === "string")
    && (row.project == null || (typeof row.project.id === "string" && typeof row.project.name === "string"));
}

export function readInbox(data: SupportInbox): SupportInbox {
  if (!Array.isArray(data.tickets) || (data.teamTickets !== undefined && !Array.isArray(data.teamTickets)))
    throw new Error("Could not read your tickets. Try again.");
  return {
    ...data, tickets: data.tickets.filter(validTicket),
    teamTickets: data.teamTickets?.filter(row => validTicket(row) && typeof row.requester === "string"),
  };
}

export function readConversation(data: SupportThread, expected?: string): SupportThread {
  if (!validTicket(data.ticket) || (expected && data.ticket.id !== expected)
    || !Array.isArray(data.messages) || typeof data.asTeam !== "boolean") {
    throw new Error("Could not read this conversation. Try again.");
  }
  const messages = data.messages.filter(row => row && Number.isSafeInteger(row.id)
    && (row.author === "customer" || row.author === "team")
    && typeof row.body === "string" && typeof row.createdAt === "string");
  if (messages.length !== data.messages.length) throw new Error("Some messages could not be read. Try again.");
  return { ...data, messages };
}

export function combineThread(base: SupportThread, next: SupportThread, earlier = false): SupportThread {
  if (base.accountId !== next.accountId || base.ticket.id !== next.ticket.id || base.asTeam !== next.asTeam) return next;
  // A write returns only the newest page. Without overlap, keep the last known
  // message as the cursor so the next incremental refresh fills the entire gap.
  const last = base.messages.at(-1);
  if (!earlier && next.older && last && next.messages[0]?.id > last.id) {
    return { ...base, ticket: next.ticket, newer: true };
  }
  const entries = new Map(base.messages.map(message => [message.id, message]));
  for (const item of next.messages) entries.set(item.id, item);
  return {
    ...(earlier ? base : next), messages: Array.from(entries.values()).sort((a, b) => a.id - b.id),
    older: earlier ? next.older : base.older,
  };
}

export function displayTime(value: string, formatter: Pick<Intl.DateTimeFormat, "format">) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? formatter.format(time) : "Time unavailable";
}
