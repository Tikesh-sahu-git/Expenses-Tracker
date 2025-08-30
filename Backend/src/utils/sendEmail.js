const nodemailer = require("nodemailer");

const sendEmail = async (to, subject, html) => {
  try {
    // Create a transporter
    const transporter = nodemailer.createTransport({
      service: "gmail", // or "outlook", "yahoo", or SMTP settings
      auth: {
        user: process.env.EMAIL_USER, // your email
        pass: process.env.EMAIL_PASS, // app password (not real password)
      },
    });

    // Send email
    await transporter.sendMail({
      from: `"Expense Tracker" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html,
    });

    console.log("✅ Email sent successfully");
  } catch (error) {
    console.error("❌ Email error:", error);
  }
};

module.exports = sendEmail;
