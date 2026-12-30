export const authFlows = {
  login: { title: "Sign in", description: "Sign in to your Usebydev account." },
  register: { title: "Create an account", description: "Use an email address you can verify." },
  "verify-email": { title: "Verify your email", description: "Enter the six-digit code sent to your email address." },
  "forgot-password": { title: "Forgot your password?", description: "Enter your email to get a one-time password reset link." },
  "reset-password": { title: "Reset password", description: "Choose a password with at least 12 characters. This signs you out on every device." },
  "two-factor": { title: "Two-factor verification", description: "Verify your sign-in with your authenticator app or a recovery code." },
  "change-password": { title: "Change password", description: "Update the password for your signed-in account." },
  "change-email": { title: "Change email", description: "Verify your current and new email addresses." },
} as const;

export type AuthFlow = keyof typeof authFlows;

export function isAuthFlow(value: string): value is AuthFlow {
  return Object.hasOwn(authFlows, value);
}
