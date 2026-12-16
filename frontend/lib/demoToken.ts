// Shaped like a JWT so the username is read the same way; the backend would reject it.
export const DEMO_TOKEN = "demo.eyJzdWIiOiJkZW1vX21hbmFnZXIifQ.demo";
export const isDemoToken = (token: string | null) => token === DEMO_TOKEN;
