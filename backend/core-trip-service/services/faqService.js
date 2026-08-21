const Faq = require("../models/Faq");

// Public, read-only landing page content — same shape as featureService.
async function listFaqs() {
  return Faq.findAll({ order: [["sort_order", "ASC"], ["id", "ASC"]] });
}

module.exports = { listFaqs };
