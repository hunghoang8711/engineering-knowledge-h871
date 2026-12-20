import {
  getCorsHeaders,
  isAccountActive,
  isAllowedOrigin,
} from "./access-control.ts";

Deno.test("allows the exact GitHub Pages and Cloudflare production origins", () => {
  if (!isAllowedOrigin("https://hunghoang8711.github.io")) throw new Error("GitHub Pages origin rejected");
  if (!isAllowedOrigin("https://engineering-knowledge-h871.hunghoang87121.workers.dev")) {
    throw new Error("Cloudflare Workers origin rejected");
  }
});

Deno.test("rejects unlisted origins without reflecting them in CORS headers", () => {
  const origin = "https://attacker.example";
  if (isAllowedOrigin(origin)) throw new Error("Unlisted origin accepted");
  if ("Access-Control-Allow-Origin" in getCorsHeaders(origin)) {
    throw new Error("Unlisted origin was reflected");
  }
});

Deno.test("allows origin-less server-to-server requests without emitting an allow-origin header", () => {
  if (!isAllowedOrigin(null)) throw new Error("Origin-less request rejected");
  if ("Access-Control-Allow-Origin" in getCorsHeaders(null)) {
    throw new Error("Unexpected allow-origin header for origin-less request");
  }
});

Deno.test("treats only active or missing lifecycle rows as active", () => {
  if (!isAccountActive("active")) throw new Error("Active account rejected");
  if (!isAccountActive(null) || !isAccountActive(undefined)) {
    throw new Error("Legacy account without lifecycle row rejected");
  }
  if (isAccountActive("disabled")) throw new Error("Disabled account accepted");
  if (isAccountActive("unknown")) throw new Error("Unknown account status accepted");
});
