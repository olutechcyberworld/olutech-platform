// Short-lived cookie that remembers where to send a visitor after Google
// returns them. It lives in its own file because a "use server" file may only
// export async functions.
export const NEXT_COOKIE = "olu_next";
