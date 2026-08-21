const { verifyAccessToken } = require("../services/jwtService");
const { error } = require("../utils/apiResonse");

// Protects routes that need a logged-in user. Expects: Authorization: Bearer <accessToken>
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return error(res, 401, "Authentication required.");
  }

  const token = authHeader.split(" ")[1];

  try {
    req.user = verifyAccessToken(token); // { id, email, role }
    next();
  } catch (err) {
    return error(res, 401, "Invalid or expired token.");
  }
}

module.exports = { authenticate };
