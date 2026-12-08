const coreDetails = [
  { words: /\b(audience|users?|for (people|customers|students|teams|members|beginners|visitors))\b/i, question: "Who will use this, and what problem should it solve for them?" },
  { words: /\b(pages?|screens?|dashboard|home page|homepage|navigation)\b/i, question: "Which pages or screens should the first version include?" },
  { words: /\b(save[ds]?|storage|database|store[ds]?|persist\w*|sync\w*)\b/i, question: "What should be saved, and should it be stored on the device or synced?" },
  { words: /\b(style|design|layout|palette|colou?rs?|theme|branding|visual)\b/i, question: "What visual style or reference should the interface follow?" },
];

const relevantDetails = [
  { topic: /\b(log[ -]?in|sign[ -]?(in|up)|accounts?|authentication)\b/i, words: /\b(passkeys?|passwords?|google|apple|magic links?|sso|roles?|permissions?|admins?)\b/i, question: "How should users sign in, and do different users need different permissions?" },
  { topic: /\b(shop|storefront|e-?commerce|subscriptions?|checkout|payments?)\b/i, words: /\b(stripe|paypal|currency|refunds?|invoices?|payment provider)\b/i, question: "How should users pay, and which payment provider should the app use?" },
];

export function findBriefQuestions(brief: string) {
  const relevant = relevantDetails.filter(({ topic }) => topic.test(brief));
  return [...relevant, ...coreDetails]
    .filter(({ words, question }) => !words.test(brief) && !brief.includes(question))
    .map(({ question }) => question);
}

export function getBriefType(brief: string) {
  if (/\b(car dealership|car sales|car listings?|car showroom|automotive|vehicle[s]?|motors dealership)\b/i.test(brief)) return "vehicles";
  if (/\b(bookings?|appointments?|reservations?)\b/i.test(brief)) return "booking";
  if (/\b(shop|storefront|checkout|e-?commerce)\b/i.test(brief)) return "shop";
  return "general";
}
