const nodemailer = require("nodemailer");  //A library that knows how to speak SMTP


let transporter = null;    //Transporter is simply the object responsible for sending emails.
if (process.env.SMTP_HOST) {   //Did the developer configure an SMTP server?
  transporter = nodemailer.createTransport({   //This creates the connection to Brevo.
    host: process.env.SMTP_HOST,   //Brevo's mail server address.
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true", // will return false for port 587 (STARTTLS)
    auth: {   //This is your application's login credentials for Brevo.
      user: process.env.SMTP_USER,   
      pass: process.env.SMTP_PASS,   
    },
  });
}

async function dispatch(to, subject, body) {
  if (transporter) {
    await transporter.sendMail({  //transporter object has methods like sendMail from nodeMailer 
      from: process.env.SMTP_FROM,
      to,
      subject,
      text: body,
    });
  } else {
    console.log(`[mailerService] (no SMTP configured) -> ${to}\nSubject: ${subject}\n${body}`);
  }
}

module.exports = { dispatch };
