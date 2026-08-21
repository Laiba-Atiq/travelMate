const { error } = require("../utils/apiResonse");

// Must run AFTER authenticate — relies on req.user already being set.
// to admin accounts (role='admin' on users, from Auth Service).
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return error(res, 403, "Admin access required.");
  }
  next();
}

module.exports = { requireAdmin };
