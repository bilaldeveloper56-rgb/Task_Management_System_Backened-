import User from "../models/User.js";
import bcrypt from "bcryptjs";
import cookie from "cookie-parser";
import { generateToken } from "../utils/generatetoken.js";
import crypto from "crypto";
import { sendOTPEmail } from "../utils/sendEmail.js"; // ◄— Import your utility
import { log } from "console";

export const signUp = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "All fields are required",
      });
    }
    const isExistingUser = await User.findOne({ email });
    if (isExistingUser) {
      return res.status(400).json({ message: "User already exists" });
    }
    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({ name, email, password: hashedPassword });
    await user.save();
    const createdUser = await User.findById(user._id).select("-password");

    res
      .status(201)
      .json({ message: "User created successfully", data: createdUser });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const isExistingUser = await User.findOne({ email }).select("+password");

    if (!isExistingUser) {
      return res.status(404).json({ message: "User not found" });
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      isExistingUser.password,
    );

    if (!isPasswordValid) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = generateToken({
      id: isExistingUser._id,
      role: isExistingUser.role,
    });
    const user = await User.findById(isExistingUser._id);
    res
      .cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      })
      .status(200)
      .json({ message: "Login successful", data: user });
  } catch (error) {
    console.error("CRITICAL ERROR DETAILS:", error);
    return res.status(500).json({
      message: "Internal server error",
      errorReason: error.message,
    });
  }
};

export const getprofile = async (req, res) => {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const finduser = await User.findById(user._id);
    if (!finduser) {
      throw new Error("User not found");
    }
    res.status(200).json({
      message: "User Details",
      success: true,
      data: finduser,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const logout = async (req, res) => {
  try {
    const token = req.cookies?.token;
    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Already logged out",
      });
    }
    res.clearCookie("token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    });
    return res.status(200).json({
      success: true,
      message: "Logged out successfully.",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// export const forgotPassword = async (req, res) => {
//   try {
//     const { email } = req.body;

//     if (!email) {
//       return res.status(400).json({
//         success: false,
//         message: "Email is required",
//       });
//     }

//     const user = await User.findOne({ email });

//     if (!user) {
//       return res.status(404).json({
//         success: false,
//         message: "User not found",
//       });
//     }

//     // Generate token
//     const resetToken = crypto.randomBytes(32).toString("hex");

//     // Hash token before storing
//     const hashedToken = crypto
//       .createHash("sha256")
//       .update(resetToken)
//       .digest("hex");

//     user.resetPasswordToken = hashedToken;

//     user.resetPasswordExpire = Date.now() + 15 * 60 * 1000; // 15 minutes

//     await user.save();

//     const resetUrl = `http://localhost:5173/reset-password/${resetToken}`;

//     // For now just return URL
//     // Later we'll send it through Nodemailer

//     return res.status(200).json({
//       success: true,
//       message: "Password reset link generated",
//       resetUrl,
//     });
//   } catch (error) {
//     return res.status(500).json({
//       success: false,
//       message: error.message,
//     });
//   }
// };



export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

  
    if (!email) {
      return res
        .status(400)
        .json({ success: false, message: "Email is required" });
    }

    const user = await User.findOne({ email });

    // For security reasons, don't tell hackers if an email doesn't exist
    if (!user) {
      return res.status(200).json({
        success: true,
        message:
          "If that email exists in our system, a verification code has been sent.",
      });
    }

    // Generate a random 6-digit number
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Save OTP to user document (Valid for 10 minutes)
    user.resetPasswordOTP = otpCode;
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000;
    await user.save();

    // Physically trigger the email utility function
    await sendOTPEmail(user.email, otpCode);

    return res.status(200).json({
      success: true,
      message: "A 6-digit verification code has been sent to your email.",
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (
      user.resetPasswordOTP !== otp ||
      user.resetPasswordExpire < Date.now()
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    user.password = hashedPassword;

    // Clear OTP
    user.resetPasswordOTP = undefined;
    user.resetPasswordExpire = undefined;

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
