const crypto = require("crypto");

function verifyInternalKey(req, res, next) {
  const key = req.headers["x-internal-key"];
  const expected = process.env.INTERNAL_API_KEY;

  const isValid =
    key &&
    expected &&
    key.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(key), Buffer.from(expected));

  if (!isValid) {
    return res.status(401).json({ success: false, message: "Unauthorized internal request." });  ////it always compares the entire length of both buffers, taking the same amount of time no matter where (or whether) a mismatch occurs and it works on binary buffer
  }
  next();
}

module.exports = { verifyInternalKey };