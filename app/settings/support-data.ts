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
};
export type TeamSupportTicket = SupportTicket & { requester: string };
export type SupportMessage = {
  id: number;
  author: "customer" | "team";
  body: string;
  createdAt: string;
};
export type SupportThread = { ticket: SupportTicket; messages: SupportMessage[] };
export type SupportInbox = { tickets: SupportTicket[]; teamTickets?: TeamSupportTicket[] };

export const supportTicketIdPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
