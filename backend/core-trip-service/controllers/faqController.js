const faqService = require("../services/faqService");
const { success, error } = require("../utils/apiResonse");

// GET /faqs — the landing page's FAQ entries, in display order.
const getFaqs = async (req, res) => {
  try {
    const faqs = await faqService.listFaqs();
    return success(res, 200, "FAQs fetched.", faqs);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not fetch FAQs.");
  }
};

module.exports = { getFaqs };
