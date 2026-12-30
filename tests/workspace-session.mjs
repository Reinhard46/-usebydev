// A real login on the isolated test server is required for private page requests.
// Client-side fixtures still control each test's account data and failure cases.
let session;
export function useWorkspaceSession(context) {
  session = context;
}
export async function signInFixture(target, origin) {
  if (!session || new URL(origin).hostname !== "127.0.0.1") {
    throw new Error("Run npm run test:workspace after building the application.");
  }
  const cookies = await session.cookies(origin);
  if (!cookies.some(cookie => cookie.httpOnly && cookie.name.includes("session_token"))) {
    throw new Error("The isolated login failed.");
  }
  await target.addCookies(cookies);
}
