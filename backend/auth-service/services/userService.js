const User = require("../models/User");

async function findUserByEmail(email) {
  return User.findOne({ where: { email } });
}

async function findUserById(id) {
  return User.findByPk(id);
}

// Profile view — never return the password hash or refresh-token internals.
async function getProfile(id) {
  return User.findByPk(id, {
    attributes: {
      exclude: ["password", "refresh_token_hash", "refresh_token_expires_at"],
    },
  });
}

// Fields a signed-in user may change about themselves. A whitelist, not a
// blacklist: a column added to `users` later is unwritable here until
// someone consciously adds it, rather than becoming client-settable the
// moment it exists. email, password, role and is_verified are all absent on
// purpose — each has its own flow, or none at all.
const EDITABLE_PROFILE_FIELDS = ["first_name", "middle_name", "last_name", "phone_number", "nationality"];

async function updateProfile(id, data) {
  const rejected = Object.keys(data).filter((k) => !EDITABLE_PROFILE_FIELDS.includes(k));
  if (rejected.length > 0) {
    const err = new Error(`These fields can't be edited here: ${rejected.join(", ")}`);
    err.statusCode = 400;
    throw err;
  }

  const user = await User.findByPk(id);
  if (!user) return null;

  for (const field of EDITABLE_PROFILE_FIELDS) {
    if (!(field in data)) continue;
    const value = data[field];
    // first_name and last_name are NOT NULL, so they are only ever trimmed.
    // The optional three accept an empty string as "clear it", which has to
    // become a real NULL rather than an empty string sitting in the column.
    if (field === "first_name" || field === "last_name") {
      user[field] = String(value).trim();
    } else {
      const trimmed = value == null ? "" : String(value).trim();
      user[field] = trimmed === "" ? null : trimmed;
    }
  }

  await user.save();
  return getProfile(id);
}

module.exports = {
  findUserByEmail,
  findUserById,
  getProfile,
  updateProfile,
};
