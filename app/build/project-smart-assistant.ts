const greeting = /^(?:(?:hi|hello+|hey|hiya)(?: there| again| smart assistant)?(?:,? how are you)?|good morning|good afternoon|good evening)$/i;
const smallTalk = /^(?:thanks|thank you|how are you|what can you do|how can you help)$/i;
const requestLeadIn = /^(?:(?:please|can you|could you|would you|help me|i (?:need|want|would like)|to) )+/i;
const vagueRequest = /^(?:fix|change|improve|update|help(?: me with)?)(?: (?:it|this|that|everything|something|(?:my |the )?(?:app|website|site|project|plan|issue|problem)))?(?: please)?$/i;
const vagueProblem = /^(?:(?:it|this|that|something|(?:(?:a|the|this|my) )?(?:app|website|site|project|page|screen|homepage)) )?(?:still )?(?:is (?:still )?broken|isn['’]t working|is (?:still )?not working|doesn['’]t work|does not work|not working)$/i;
const changeRequest = /\b(?:add|build|change|create|delete|enable|fix|hide|improve|keep|let|make|move|remove|rename|replace|set|show|support|turn|update|use|want|need)\b/i;
const reportedProblem = /\b(?:broken|crash(?:es|ing)?|error|fails?|stuck|stays disabled|does(?:n['’]t| not)|is(?:n['’]t| not)|can(?:not|['’]t)|won['’]t|never)\b/i;
const nextStepQuestion = /^(?:what(?:['’]s| is) (?:next|the next step)|what (?:should|do|can) (?:i|we) (?:do|build|work on) next|what should (?:i|we) prioritize|what do you (?:suggest|recommend)|where (?:should|do) (?:i|we) start|help me with the next step)(?: (?:on|for|in) (?:this|the|my) project)?$/i;
const projectQuestion = /^(?:what are (?:we|you) building|what(?:['’]s| is) (?:this|the|my) project about|what(?:['’]s| is) (?:our|the|my|the current) (?:goal|(?:build )?plan|project brief)|(?:summarize|explain|show me) (?:this|the|my|the current) (?:project|(?:build )?plan|project brief))$/i;
const progressQuestion = /^(?:what(?:['’]s| is) (?:done|complete|left|left to do)|what have (?:i|we) (?:finished|completed)|how(?:['’]s| is) (?:the|my|this) project going|(?:show me|check) (?:the|my|our) (?:project )?progress)$/i;
const vagueFix = /^fix (?:(?:a|the|this|my) )?(?:page|screen|homepage|website|site|app|it)(?: please)?$/i;
const vagueColorChange = /^(?:change|update|adjust|improve|fix|redo|switch) (?:(?:the|my|our) )?(?:colou?rs?|colou?r scheme|palette)(?: (?:as well|too|please))*$/i;
const openQuestion = /^(?:what|which|why|how|where|when|who)\b/i;
const issueObservation = /^when (?:i|we|you|users|customers)\b/i;
const requestHeading = "Requested change\n";
const platformHeading = "\n\nProject platforms\n";

export const projectIssueQuestion = "What happens when you use the page or screen?";

export const projectIssueOptions = [
  { id: "readability", label: "Text or layout is hard to read", followUp: "Which page or screen is hard to read, and what looks wrong? For example, text may be too small, low contrast, or overlapping." },
  { id: "interaction", label: "A button or link doesn’t work", followUp: "Which button or link were you using, and what should happen when you select it?" },
  { id: "loading", label: "A page won’t load or shows an error", followUp: "Which page fails to load? If there’s an error message, share what it says." },
  { id: "other", label: "Something else", followUp: "Tell me which page or screen you were on, what happened, and what you expected." },
] as const;

export const projectColorIssue = {
  id: "colors",
  label: "Color change",
  followUp: "Which colors would you like to change? Tell me what part of the page and what color or style you want. For example, make the booking buttons dark blue.",
} as const;

export const projectIssues = [...projectIssueOptions, projectColorIssue];
export type ProjectIssue = (typeof projectIssues)[number];

export type ProjectAssistantContext = {
  brief: string;
  steps: readonly string[];
  completedSteps: readonly string[];
  issue?: ProjectIssue;
};

function requestText(draft: string) {
  return draft.startsWith(requestHeading)
    ? draft.slice(requestHeading.length).split(platformHeading)[0].trim()
    : draft;
}

function requestWords(request: string) {
  return request.replace(/[.!?]+$/g, "").trim().replace(/\s+/g, " ");
}

export function conversationReply(input: string, context: "build" | "project") {
  const words = requestWords(input);
  if (greeting.test(words)) return context === "build"
    ? "Hi! What would you like to build? Tell me your idea and I’ll help you plan it."
    : "Hi! What would you like help with on this project?";
  if (smallTalk.test(words)) return "I can help you clarify an idea, work out what to do next, or prepare a request for your build plan. What would you like to work on?";
}

export function asksAboutProjectIssue(input: string) {
  const intent = requestWords(requestText(input.trim())).replace(requestLeadIn, "");
  return vagueFix.test(intent) || vagueProblem.test(intent);
}

export function asksAboutProjectColors(input: string) {
  return vagueColorChange.test(requestWords(requestText(input.trim())).replace(requestLeadIn, ""));
}

export function reviewProjectRequest(input: string, platformNames: string, context?: ProjectAssistantContext): { preview: string[]; reply?: string } {
  const draft = input.trim();
  if (!draft) return { preview: [] };

  const text = requestText(draft);
  const reply = conversationReply(text, "project");
  if (reply) return { preview: [], reply };
  const words = requestWords(text);
  if (nextStepQuestion.test(words) || progressQuestion.test(words)) {
    if (!context?.steps.length) {
      return { preview: [], reply: "What outcome would you like to reach first? We can use that to work out the next step." };
    }
    const openSteps = context.steps.filter((step) => !context.completedSteps.includes(step));
    const progress = progressQuestion.test(words) ? `${context.steps.length - openSteps.length} of ${context.steps.length} build checklist items are marked complete. ` : "";
    const next = openSteps[0];
    return { preview: [], reply: next
      ? `${progress}The next open item in your build checklist is “${next}”`
      : `${progress}Your build checklist is complete. What would you like to review or work on next?` };
  }
  if (projectQuestion.test(words) && context?.brief.trim()) {
    const brief = context.brief.trim().replace(/\s+/g, " ");
    const excerpt = brief.length > 240 ? `${brief.slice(0, 237).trimEnd()}…` : brief;
    return { preview: [], reply: `Your current project brief says, “${excerpt}” What part would you like to work on?` };
  }
  const intent = words.replace(requestLeadIn, "");
  if (asksAboutProjectIssue(draft)) return { preview: [], reply: projectIssueQuestion };
  if (asksAboutProjectColors(draft)) return { preview: [], reply: projectColorIssue.followUp };
  const issue = context?.issue;
  const startsWithQuestion = openQuestion.test(words) && !(issue && issueObservation.test(words));
  if (startsWithQuestion || vagueRequest.test(intent) || words.split(" ").length < 2 || !(issue || changeRequest.test(words) || reportedProblem.test(words))) {
    return { preview: [], reply: issue?.followUp ?? "What are you trying to get done, or what’s getting in the way? A little detail will help me suggest a next step." };
  }

  if (draft.startsWith(requestHeading)) return { preview: [draft] };
  const preview = [`${requestHeading}${issue && issue.id !== "other" ? `${issue.label}\n` : ""}${draft}`];
  if (platformNames) preview.push(`Project platforms\n${platformNames}`);
  return { preview: preview.join("\n\n").length <= 4000 ? preview : [draft] };
}
