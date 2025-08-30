
const User = require("../models/user.model");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const sendEmail = require("../utils/sendEmail");
const crypto = require("crypto");
const { validationResult } = require("express-validator");

// For production, use Redis or database instead
let otpCache = new Map();

// Constants
const OTP_EXPIRY_TIME = 10 * 60 * 1000; // 10 minutes
const OTP_LENGTH = 6;

// Generate OTP
const generateOtp = () => {
  return crypto.randomInt(10 ** (OTP_LENGTH - 1), 10 ** OTP_LENGTH - 1);
};

// Email template generator
const generateOtpEmailTemplate = (userName, otp) => `
<div style="font-family: 'Roboto', Arial, sans-serif; background-color: #f4f6f9; padding: 30px; color: #333;">
  <div style="max-width: 600px; margin: auto; background: #ffffff; border-radius: 12px; 
              box-shadow: 0 4px 16px rgba(0,0,0,0.08); padding: 40px;">

    <!-- Header -->
    <h2 style="color: #1a73e8; text-align: center; font-size: 24px; font-weight: 600; margin-bottom: 20px;">
      🔐 Verify Your Account
    </h2>

    <!-- Greeting -->
    <p style="font-size: 16px; line-height: 1.6; margin-bottom: 15px;">
      Hello <b style="color: #222;">${userName}</b>,
    </p>

    <!-- Message -->
    <p style="font-size: 15px; line-height: 1.6; color: #555; margin-bottom: 25px;">
      Thank you for signing up with <b>Expense Tracker</b> 🎉 <br>
      To complete your registration, please use the One-Time Password (OTP) below:
    </p>

    <!-- OTP Box -->
    <div style="text-align: center; margin: 30px 0;">
      <span style="font-size: 32px; font-weight: bold; color: #1a73e8; letter-spacing: 4px; 
                   background: #eef3fc; padding: 14px 28px; border-radius: 10px; 
                   display: inline-block; border: 1px solid #d0e2ff;">
        ${otp}
      </span>
    </div>

    <!-- Expiry Note -->
    <p style="font-size: 14px; line-height: 1.6; color: #777; margin-bottom: 20px;">
      ⏳ This OTP will expire in <b>10 minutes</b>. <br>
      ⚠️ Please do not share it with anyone for security reasons.
    </p>

    <!-- Closing -->
    <p style="font-size: 15px; line-height: 1.6; color: #333;">
      Best Regards, <br>
      <b style="color: #1a73e8;">Expense Tracker Team</b>
    </p>

    <!-- Footer -->
    <hr style="border: none; border-top: 1px solid #eee; margin: 25px 0;">
    <p style="font-size: 12px; color: #999; text-align: center; line-height: 1.5;">
      If you did not request this email, you can safely ignore it. <br>
      © ${new Date().getFullYear()} Expense Tracker. All rights reserved.
    </p>
  </div>
</div>
`;


// Common response functions
const sendErrorResponse = (res, statusCode, message) => {
  return res.status(statusCode).json({ message });
};

const sendSuccessResponse = (res, statusCode, data = {}) => {
  return res.status(statusCode).json({ ...data });
};

// Common validation function
const validateRequest = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      message: "Validation failed", 
      errors: errors.array() 
    });
  }
  return null;
};

// Set JWT cookie
const setJwtCookie = (res, token) => {
  res.cookie(process.env.JWT_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: parseInt(process.env.JWT_COOKIE_EXPIRE) * 24 * 60 * 60 * 1000,
  });
};

// Send OTP email
const sendOtpEmail = async (email, userName, otp, subject) => {
  const html = generateOtpEmailTemplate(userName, otp);
  await sendEmail(email, subject, html);
};

// Clean expired OTPs
const cleanExpiredOtps = () => {
  const now = Date.now();
  for (const [email, data] of otpCache.entries()) {
    if (now - data.timestamp > OTP_EXPIRY_TIME) {
      otpCache.delete(email);
    }
  }
};

// Main controller functions
const registerUser = async (req, res) => {
  try {
    const validationError = validateRequest(req, res);
    if (validationError) return validationError;

    const { name, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return sendErrorResponse(res, 400, "User already exists");
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await User.create({ name, email, password: hashedPassword });

    const otp = generateOtp();
    otpCache.set(email, { otp, timestamp: Date.now() });

    await sendOtpEmail(
      email, 
      name, 
      otp, 
      "OTP for Account Verification"
    );

    return sendSuccessResponse(res, 201, {
      message: "User registered successfully. Please check your email for the OTP.",
      userId: newUser._id
    });

  } catch (error) {
    console.error("Registration error:", error);
    return sendErrorResponse(res, 500, "Internal server error");
  }
};

const verifyOtp = async (req, res) => {
  try {
    const validationError = validateRequest(req, res);
    if (validationError) return validationError;

    const { email, otp } = req.body;

    cleanExpiredOtps();

    const otpData = otpCache.get(email);
    if (!otpData) {
      return sendErrorResponse(res, 400, "OTP not generated or expired");
    }

    if (parseInt(otp) !== otpData.otp) {
      return sendErrorResponse(res, 400, "Invalid OTP");
    }

    // OTP verified
    otpCache.delete(email);
    await User.findOneAndUpdate({ email }, { isVerified: true });

    const user = await User.findOne({ email });
    const token = jwt.sign(
      { id: user._id }, 
      process.env.JWT_SECRET, 
      { expiresIn: process.env.JWT_EXPIRE }
    );

    setJwtCookie(res, token);

    return sendSuccessResponse(res, 200, {
      message: "Account verified successfully.",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });

  } catch (error) {
    console.error("OTP verification error:", error);
    return sendErrorResponse(res, 500, "Internal server error");
  }
};

const loginUser = async (req, res) => {
  try {
    const validationError = validateRequest(req, res);
    if (validationError) return validationError;

    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return sendErrorResponse(res, 401, "Invalid email or password");
    }

    if (!user.isVerified) {
      return sendErrorResponse(res, 401, "Please verify your account first");
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return sendErrorResponse(res, 401, "Invalid email or password");
    }

    const token = jwt.sign(
      { id: user._id },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE }
    );

    setJwtCookie(res, token);

    return sendSuccessResponse(res, 200, {
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });

  } catch (error) {
    console.error("Login error:", error);
    return sendErrorResponse(res, 500, "Internal server error");
  }
};

const logoutUser = (req, res) => {
  res
    .clearCookie(process.env.JWT_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    })
    .status(200)
    .json({ message: "Logout successful" });
};

const resendOtp = async (req, res) => {
  try {
    const validationError = validateRequest(req, res);
    if (validationError) return validationError;

    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return sendErrorResponse(res, 404, "User not found");
    }

    const otp = generateOtp();
    otpCache.set(email, { otp, timestamp: Date.now() });

    await sendOtpEmail(
      email, 
      user.name, 
      otp, 
      "New OTP for Account Verification"
    );

    return sendSuccessResponse(res, 200, {
      message: "New OTP sent successfully"
    });

  } catch (error) {
    console.error("Resend OTP error:", error);
    return sendErrorResponse(res, 500, "Internal server error");
  }
};

module.exports = { 
  registerUser, 
  verifyOtp, 
  loginUser, 
  logoutUser, 
  resendOtp 
};


// const User = require("../models/user.model");
// const bcrypt = require("bcrypt");
// const jwt = require("jsonwebtoken");
// const sendEmail = require("../utils/sendEmail");
// const crypto = require("crypto");

// let otpCache = {}; // Cache to store OTPs temporarily (for demo purposes, use a DB or Redis for production)

// // Generate OTP
// const generateOtp = () => {
//   const otp = crypto.randomInt(100000, 999999); // 6 digit OTP
//   return otp;
// };

// const registerUser = async (req, res) => {
//   const { name, email, password } = req.body;

//   try {
//     // Validate input
//     if (!name || !email || !password) {
//       return res.status(400).json({ message: "Name, email, and password are required" });
//     }

//     const existingUser = await User.findOne({ email });
//     if (existingUser) {
//       return res.status(400).json({ message: "User already exists" });
//     }

//     const hashedPassword = await bcrypt.hash(password, 10);
//     const newUser = await User.create({ name, email, password: hashedPassword });

//     // Generate OTP
//     const otp = generateOtp();
//     otpCache[email] = { otp, timestamp: Date.now() }; // Store OTP with timestamp

//     // Send OTP email
//     const subject = "OTP for Account Verification";
//     const html = `
//   <div style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
//     <div style="max-width: 600px; margin: auto; background: #ffffff; border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); padding: 30px;">
      
//       <h2 style="color: #2c3e50; text-align: center;">🔐 Verify Your Account</h2>
      
//       <p style="font-size: 16px; color: #333;">Hello <b>${user.name}</b>,</p>
      
//       <p style="font-size: 15px; color: #555;">
//         Thank you for signing up with <b>Expense Tracker</b> 🎉 <br>
//         To complete your registration, please use the One-Time Password (OTP) below:
//       </p>
      
//       <div style="text-align: center; margin: 30px 0;">
//         <span style="font-size: 28px; font-weight: bold; color: #1a73e8; letter-spacing: 3px; background: #f1f3f6; padding: 12px 20px; border-radius: 8px; display: inline-block;">
//           ${otp}
//         </span>
//       </div>
      
//       <p style="font-size: 14px; color: #777;">
//         This OTP will expire in <b>10 minutes</b>. Please do not share it with anyone for security reasons.  
//       </p>
      
//       <p style="font-size: 15px; color: #333;">Best Regards, <br><b>Expense Tracker Team</b></p>
      
//       <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
      
//       <p style="font-size: 12px; color: #aaa; text-align: center;">
//         If you did not request this email, you can safely ignore it.
//       </p>
//     </div>
//   </div>
// `;


//     await sendEmail(email, subject, html);

//     return res.status(201).json({
//       message: "User registered successfully. Please check your email for the OTP.",
//       userId: newUser._id
//     });
//   } catch (error) {
//     console.error("Registration error:", error);
//     return res.status(500).json({ message: "Internal server error" });
//   }
// };

// const verifyOtp = async (req, res) => {
//   const { email, otp } = req.body;
//   const OTP_EXPIRY_TIME = 10 * 60 * 1000; // 10 minutes

//   try {
//     // Validate input
//     if (!email || !otp) {
//       return res.status(400).json({ message: "Email and OTP are required" });
//     }

//     // Check if OTP exists and is not expired
//     if (!otpCache[email]) {
//       return res.status(400).json({ message: "OTP not generated for this email" });
//     }

//     if ((Date.now() - otpCache[email].timestamp) > OTP_EXPIRY_TIME) {
//       delete otpCache[email]; // Clean up expired OTP
//       return res.status(400).json({ message: "OTP expired" });
//     }

//     // Check if OTP matches
//     if (parseInt(otp) === otpCache[email].otp) {
//       // OTP verified, proceed to activate account
//       delete otpCache[email]; // Remove OTP from cache once verified

//       // Update user as verified
//       await User.findOneAndUpdate({ email }, { isVerified: true });

//       // Generate JWT and login the user
//       const user = await User.findOne({ email });
//       const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
//         expiresIn: process.env.JWT_EXPIRE,
//       });

//       return res
//         .status(200)
//         .cookie(process.env.JWT_COOKIE_NAME, token, {
//           httpOnly: true,
//           secure: process.env.NODE_ENV === "production",
//           sameSite: "strict",
//           maxAge: parseInt(process.env.JWT_COOKIE_EXPIRE) * 24 * 60 * 60 * 1000,
//         })
//         .json({
//           message: "Account verified successfully.",
//           token,
//           user: {
//             id: user._id,
//             name: user.name,
//             email: user.email,
//           },
//         });
//     } else {
//       return res.status(400).json({ message: "Invalid OTP" });
//     }
//   } catch (error) {
//     console.error("OTP verification error:", error);
//     return res.status(500).json({ message: "Internal server error" });
//   }
// };

// const loginUser = async (req, res) => {
//   const { email, password } = req.body;

//   try {
//     // Validate input
//     if (!email || !password) {
//       return res.status(400).json({ message: "Email and password are required" });
//     }

//     const user = await User.findOne({ email });
//     if (!user) {
//       return res.status(401).json({ message: "Invalid email or password" });
//     }

//     // Check if user is verified
//     if (!user.isVerified) {
//       return res.status(401).json({ message: "Please verify your account first" });
//     }

//     const isMatch = await bcrypt.compare(password, user.password);
//     if (!isMatch) {
//       return res.status(401).json({ message: "Invalid email or password" });
//     }

//     const token = jwt.sign(
//       { id: user._id },
//       process.env.JWT_SECRET,
//       { expiresIn: process.env.JWT_EXPIRE }
//     );

//     return res
//       .status(200)
//       .cookie(process.env.JWT_COOKIE_NAME, token, {
//         httpOnly: true,
//         secure: process.env.NODE_ENV === "production",
//         sameSite: "strict",
//         maxAge: parseInt(process.env.JWT_COOKIE_EXPIRE) * 24 * 60 * 60 * 1000,
//       })
//       .json({
//         message: "Login successful",
//         token,
//         user: {
//           id: user._id,
//           name: user.name,
//           email: user.email,
//         },
//       });
//   } catch (error) {
//     console.error("Login error:", error);
//     return res.status(500).json({ message: "Internal server error" });
//   }
// };

// const logoutUser = (req, res) => {
//   res
//     .clearCookie(process.env.JWT_COOKIE_NAME, {
//       httpOnly: true,
//       secure: process.env.NODE_ENV === "production",
//       sameSite: "strict",
//     })
//     .status(200)
//     .json({ message: "Logout successful" });
// };

// // Resend OTP endpoint
// const resendOtp = async (req, res) => {
//   const { email } = req.body;

//   try {
//     // Validate input
//     if (!email) {
//       return res.status(400).json({ message: "Email is required" });
//     }

//     const user = await User.findOne({ email });
//     if (!user) {
//       return res.status(404).json({ message: "User not found" });
//     }

//     // Generate new OTP
//     const otp = generateOtp();
//     otpCache[email] = { otp, timestamp: Date.now() }; // Store OTP with timestamp

//     // Send OTP email
//     const subject = "New OTP for Account Verification";
//     const html = `
//       <div style="font-family: Arial, sans-serif; background-color: #f9f9f9; padding: 20px;">
//         <div style="max-width: 600px; margin: auto; background: #ffffff; border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); padding: 30px;">
          
//           <h2 style="color: #2c3e50; text-align: center;">🔐 Verify Your Account</h2>
          
//           <p style="font-size: 16px; color: #333;">Hello <b>${user.name}</b>,</p>
          
//           <p style="font-size: 15px; color: #555;">
//             Thank you for signing up with <b>Expense Tracker</b> 🎉 <br>
//             To complete your registration, please use the One-Time Password (OTP) below:
//           </p>
          
//           <div style="text-align: center; margin: 30px 0;">
//             <span style="font-size: 28px; font-weight: bold; color: #1a73e8; letter-spacing: 3px; background: #f1f3f6; padding: 12px 20px; border-radius: 8px; display: inline-block;">
//               ${otp}
//             </span>
//           </div>
          
//           <p style="font-size: 14px; color: #777;">
//             This OTP will expire in <b>10 minutes</b>. Please do not share it with anyone for security reasons.  
//           </p>
          
//           <p style="font-size: 15px; color: #333;">Best Regards, <br><b>Expense Tracker Team</b></p>
          
//           <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          
//           <p style="font-size: 12px; color: #aaa; text-align: center;">
//             If you did not request this email, you can safely ignore it.
//           </p>
//         </div>
//       </div>
//     `;


//     await sendEmail(email, subject, html);

//     return res.status(200).json({ message: "New OTP sent successfully" });
//   } catch (error) {
//     console.error("Resend OTP error:", error);
//     return res.status(500).json({ message: "Internal server error" });
//   }
// };

// module.exports = { registerUser, verifyOtp, loginUser, logoutUser, resendOtp };