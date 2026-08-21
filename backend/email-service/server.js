const express = require("express");
require("dotenv").config();

const { connectDB } = require("./config/db");
require("./models/Email");

// No CORS middleware here on purpose. This service is called only by other
// services over the internal network, never by a browser, so there is no
// cross-origin request to permit — and adding the header would only make it
// reachable from a page if it were ever exposed by mistake.
const app = express();

app.use(express.json());

const emailRoutes = require("./routes/emailRoutes");
app.use("/", emailRoutes);

app.get("/health", (req, res) => res.json({ status: "ok" }));

const PORT = process.env.PORT || 5003;

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Email Service is running on http://localhost:${PORT}`);
  });
});
