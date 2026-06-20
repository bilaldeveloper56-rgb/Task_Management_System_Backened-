import nodemailer from "nodemailer";

export const sendOTPEmail = async (toEmail, otpCode) => {
  try {
    // 1. Create a transporter using credentials from your .env file
    const transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    // 2. Define the email layout and message structure
    const mailOptions = {
      from: `"Your App Security" <${process.env.EMAIL_FROM}>`,
      to: toEmail,
      subject: "Password Reset Verification Code",
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #eee; max-width: 600px;">
          <h2 style="color: #333;">Password Reset Request</h2>
          <p>We received a request to reset your account password. Use the verification code below to proceed:</p>
          <div style="background-color: #f4f4f4; padding: 15px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 5px; color: #4F46E5; margin: 20px 0;">
            ${otpCode}
          </div>
          <p style="color: #666; font-size: 12px;">This code is highly sensitive and will expire in 10 minutes. Do not share this code with anyone.</p>
        </div>
      `,
    };

    // 3. Send the email out
    const info = await transporter.sendMail(mailOptions);
    console.log("Reset Email sent successfully:", info.messageId);
    return true;
  } catch (error) {
    console.error("Nodemailer failed to send email:", error.message);
    throw new Error("Email delivery failed");
  }
};
