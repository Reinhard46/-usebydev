export const contactTopics = {
  privacy: "Privacy question",
  access: "Access or correct my data",
  deletion: "Request deletion",
  account: "I can’t sign in",
  agreement: "Terms or processing agreement",
  product: "Product or pricing question",
};

export type ContactTopic = keyof typeof contactTopics;
export const contactMessageLimit = 2000;
export type ContactRequest = { email: string; topic: ContactTopic; requestId: string; message?: string };
export type ContactItem = ContactRequest & { createdAt: string };

export function readContact(input: unknown): ContactRequest | null {
  if (!input || typeof input !== "object") return null;
  const { email, topic, requestId, message } = input as Partial<ContactRequest>;
  if (!email || typeof email !== "string" || email.length > 254
    || !/^[^\s@<>?,;:&#%]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email.trim())
    || !topic || typeof topic !== "string" || !Object.hasOwn(contactTopics, topic)
    || typeof requestId !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(requestId)) return null;
  // Older clients and existing inbox entries may have requested a reply without a message.
  if (message === undefined || message === null) return { email: email.trim(), topic, requestId };
  if (typeof message !== "string" || !message.trim() || message.length > contactMessageLimit || message.includes("\0")) return null;
  return { email: email.trim(), topic, requestId, message: message.trim() };
}
