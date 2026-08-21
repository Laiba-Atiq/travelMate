const rateLimit = require("express-rate-limit");

// Rate limits on the endpoints that accept a guess.
//
// The OTP flow already limits itself — a code expires, wrong entries are
// counted, and resends are capped per window. Passwords had no equivalent:
// /login would accept attempts as fast as they could be sent, which makes
// an offline-quality guessing attack possible online. bcrypt makes each
// attempt slow, but slow is not a limit.
//
// Counted per IP and held in memory. That is the right trade for a single
// instance and the wrong one behind several — a shared store (Redis) would
// be needed for the count to mean anything across processes.
//
// `skipSuccessfulRequests` on the sign-in limiter matters: a person who
// signs in correctly, signs out and signs in again is not an attacker, and
// counting their successes would eventually lock them out of their own
// account. Only failures count toward the limit.

function limiter({ windowMs, max, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    max,
    skipSuccessfulRequests,
    standardHeaders: true, // RateLimit-* headers, so a client can see where it stands
    legacyHeaders: false,
    // Matches the shape every other endpoint returns, so the frontend's
    // error handling needs no special case for a 429.
    handler: (req, res) =>
      res.status(429).json({ success: false, message, errors: null }),
  });
}

// Failed sign-ins only. Ten wrong passwords in fifteen minutes is far more
// than a person mistypes and far less than a guessing run needs.
const loginLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  message: "Too many sign-in attempts. Please wait a few minutes and try again.",
});

// Account creation. Generous enough for a shared network, tight enough that
// the address space cannot be walked.
const registerLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: "Too many accounts created from here. Please try again later.",
});

// Anything that causes an email to be sent. These are already bounded
// per-address by the OTP service; this bounds them per-origin as well, so
// one host cannot use the service to send mail to many addresses.
const emailLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  max: 15,
  message: "Too many requests. Please wait a while before trying again.",
});

module.exports = { loginLimiter, registerLimiter, emailLimiter };
