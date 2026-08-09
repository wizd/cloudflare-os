// Minimal SMTP submission client for Cloudflare Workers, built on `cloudflare:sockets`.
//
// Supports the six commands needed for authenticated outbound mail on port 465 (implicit TLS) or
// 587 (STARTTLS): EHLO, AUTH LOGIN, MAIL FROM, RCPT TO, DATA, QUIT. Intentionally small — this
// code sits on the authentication path and holds SMTP credentials, so a third-party mailer is a
// heavier dependency than the protocol warrants.
//
// Port 25 is blocked by Workers; use 465 or 587.

import { connect } from "cloudflare:sockets";

/** SMTP submission settings. Secrets (`pass`) must never be logged. */
export type SmtpConfig = {
  host: string;
  port: number;
  /** When true, connect with implicit TLS (typical for port 465). Otherwise STARTTLS. */
  secure: boolean;
  user: string;
  pass: string;
  /** RFC 5322 From header value, e.g. `Name <user@example.com>` or a bare address. */
  from: string;
};

/** Outbound message. Bodies are sent as UTF-8 text/plain. */
export type SmtpMessage = {
  to: string;
  subject: string;
  text: string;
};

const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * Send one plaintext email over SMTP. Throws on protocol or transport errors.
 *
 * Does not log credentials, recipients, subjects, or message bodies.
 */
export async function sendMail(config: SmtpConfig, msg: SmtpMessage): Promise<void> {
  // `Socket` is a Workers runtime global (not a named export of cloudflare:sockets).
  let socket: Socket = connect(
    { hostname: config.host, port: config.port },
    { secureTransport: config.secure ? "on" : "starttls", allowHalfOpen: false },
  );

  let writer = socket.writable.getWriter();
  let reader = socket.readable.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const deadline = Date.now() + DEFAULT_TIMEOUT_MS;

  async function readResponse(): Promise<{ code: number; lines: string[] }> {
    const lines: string[] = [];
    while (true) {
      if (Date.now() > deadline) throw new Error("SMTP response timed out");
      const nl = buffer.indexOf("\n");
      if (nl < 0) {
        const { value, done } = await reader.read();
        if (done) throw new Error("SMTP connection closed unexpectedly");
        buffer += decoder.decode(value, { stream: true });
        continue;
      }
      const line = buffer.slice(0, nl).replace(/\r$/, "");
      buffer = buffer.slice(nl + 1);
      lines.push(line);
      // Multi-line replies use "250-..." continuations; the final line is "250 ...".
      if (line.length >= 4 && line[3] === " ") {
        const code = Number(line.slice(0, 3));
        if (!Number.isFinite(code)) throw new Error(`Invalid SMTP response: ${line}`);
        return { code, lines };
      }
    }
  }

  async function command(cmd: string, expect: number | number[]): Promise<void> {
    await writer.write(new TextEncoder().encode(cmd + "\r\n"));
    const { code, lines } = await readResponse();
    const expected = Array.isArray(expect) ? expect : [expect];
    if (!expected.includes(code)) {
      throw new Error(`SMTP ${cmd.split(" ")[0]} failed (${code}): ${lines[lines.length - 1] ?? ""}`);
    }
  }

  try {
    {
      const { code } = await readResponse();
      if (code !== 220) throw new Error(`SMTP greeting failed (${code})`);
    }

    if (!config.secure) {
      await command("EHLO localhost", 250);
      await command("STARTTLS", 220);
      // startTls() returns a new Socket; the old one is closed and its readers/writers are dead.
      writer.releaseLock();
      reader.releaseLock();
      socket = socket.startTls();
      writer = socket.writable.getWriter();
      reader = socket.readable.getReader();
      buffer = "";
    }

    await command("EHLO localhost", 250);
    await command("AUTH LOGIN", 334);
    await command(btoa(config.user), 334);
    await command(btoa(config.pass), 235);

    const fromAddr = extractAddress(config.from);
    const toAddr = extractAddress(msg.to);
    await command(`MAIL FROM:<${fromAddr}>`, 250);
    await command(`RCPT TO:<${toAddr}>`, [250, 251]);
    await command("DATA", 354);

    const body = buildMimeMessage(config.from, msg.to, msg.subject, msg.text);
    await writer.write(new TextEncoder().encode(body + "\r\n.\r\n"));
    {
      const { code, lines } = await readResponse();
      if (code !== 250) {
        throw new Error(`SMTP DATA failed (${code}): ${lines[lines.length - 1] ?? ""}`);
      }
    }

    try {
      await command("QUIT", 221);
    } catch {
      // Server may close after QUIT; ignore.
    }
  } finally {
    try { writer.releaseLock(); } catch { /* already released */ }
    try { reader.releaseLock(); } catch { /* already released */ }
    try { void socket.close(); } catch { /* already closed */ }
  }
}

/** Pull a bare addr-spec out of `Name <addr>` or return the trimmed input. */
export function extractAddress(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).trim();
}

/**
 * Build a minimal MIME message. Subject uses RFC 2047 encoded-word when non-ASCII;
 * body is base64-encoded UTF-8 text/plain. Dot-stuffs lines beginning with `.`.
 */
export function buildMimeMessage(from: string, to: string, subject: string, text: string): string {
  const encodedSubject = encodeSubject(subject);
  const encodedBody = btoa(unescape(encodeURIComponent(text))).replace(/.{76}/g, "$&\r\n");
  const headers = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  const raw = headers.join("\r\n") + "\r\n\r\n" + encodedBody;
  // Dot-stuffing: lines that start with '.' must be prefixed with another '.'.
  return raw.replace(/^\./gm, "..");
}

/** RFC 2047 encoded-word for subjects that contain non-ASCII. */
export function encodeSubject(subject: string): string {
  if (/^[\x20-\x7E]*$/.test(subject)) return subject;
  const b64 = btoa(unescape(encodeURIComponent(subject)));
  return `=?UTF-8?B?${b64}?=`;
}
