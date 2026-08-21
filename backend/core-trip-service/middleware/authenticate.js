const jwt = require("jsonwebtoken");
const { error } = require("../utils/apiResonse");

// Verifies access tokens issued by the Auth Service. This service doesn't
// call Auth over HTTP to check a token — it verifies the JWT signature
// locally, using the SAME secret Auth signed it with (must match
// JWT_SECRET in auth-service/.env exactly). This is standard for
// stateless JWT auth across services: any service holding the secret can
// verify a token without a network call back to Auth.
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return error(res, 401, "Authentication required.");
  }

  const token = authHeader.split(" ")[1];

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET); // { id, email, role }
    next();
  } catch (err) {
    return error(res, 401, "Invalid or expired token.");
  }
}

module.exports = { authenticate };
