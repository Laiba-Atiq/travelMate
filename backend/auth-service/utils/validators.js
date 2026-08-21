function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isStrongPassword(password) {
  // At least 8 characters, 1 uppercase, 1 lowercase,
  // 1 number, and 1 special character
  const passwordRegex =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&^#()_\-+=])[A-Za-z\d@$!%*?&^#()_\-+=]{8,}$/;

  return typeof password === "string" && passwordRegex.test(password);
}

function validateRegisterInput({
  first_name,
  middle_name,
  last_name,
  email,
  password,
}) {
  const errors = [];

  if (!first_name || typeof first_name !== "string" || first_name.trim().length < 2) {
    errors.push("First name must be at least 2 characters long.");
  }

  if (
    middle_name &&
    (typeof middle_name !== "string" || middle_name.trim().length < 2)
  ) {
    errors.push("Middle name must be at least 2 characters long.");
  }

  if (!last_name || typeof last_name !== "string" || last_name.trim().length < 2) {
    errors.push("Last name must be at least 2 characters long.");
  }

  if (!email || !isValidEmail(email)) {
    errors.push("A valid email is required.");
  }

  if (!password || !isStrongPassword(password)) {
    errors.push(
      "Password must be at least 8 characters long and include an uppercase letter, a lowercase letter, a number, and a special character."
    );
  }

  return errors;
}

function validateLoginInput({ email, password }) {
  const errors = [];

  if (!email || !isValidEmail(email)) {
    errors.push("A valid email is required.");
  }
  if (!password) {
    errors.push("Password is required.");
  }

  return errors;
}

// PATCH /profile. Every field is optional — a profile edit sends only what
// changed — so each rule fires only when the key is actually present.
// Deliberately NOT here: email (changing it needs re-verification and has a
// uniqueness collision path of its own), password (its own OTP flow), role
// and is_verified (never client-settable).
//
// Empty string is meaningful for the nullable fields: it means "clear this",
// which is different from omitting the key. The service turns it into NULL.
function validateProfileInput(data) {
  const errors = [];

  for (const field of ["first_name", "last_name"]) {
    if (field in data) {
      const value = data[field];
      if (typeof value !== "string" || value.trim().length < 2) {
        errors.push(`${field === "first_name" ? "First" : "Last"} name must be at least 2 characters long.`);
      }
    }
  }

  if ("middle_name" in data && data.middle_name !== null && data.middle_name !== "") {
    if (typeof data.middle_name !== "string" || data.middle_name.trim().length < 2) {
      errors.push("Middle name must be at least 2 characters long.");
    }
  }

  if ("phone_number" in data && data.phone_number !== null && data.phone_number !== "") {
    const phone = String(data.phone_number).trim();
    // Permissive on purpose: international formats vary wildly and this is a
    // contact field, not something the app dials. It only rejects input that
    // clearly isn't a phone number at all.
    if (!/^[+()\d][\d\s()+-]{5,19}$/.test(phone)) {
      errors.push("Phone number doesn't look valid.");
    }
  }

  if ("nationality" in data && data.nationality !== null && data.nationality !== "") {
    if (typeof data.nationality !== "string" || data.nationality.trim().length < 2) {
      errors.push("Nationality must be at least 2 characters long.");
    }
  }

  return errors;
}

module.exports = {
  isValidEmail,
  isStrongPassword,
  validateRegisterInput,
  validateLoginInput,
  validateProfileInput,
};
