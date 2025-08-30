
const express = require("express");
const { 
  registerUser, 
  loginUser, 
  logoutUser, 
  verifyOtp, 
  resendOtp 
} = require("../controllers/user.controller");

const router = express.Router();

router.post("/register", registerUser);      // User Registration
router.post("/verify-otp", verifyOtp);       // OTP Verification
router.post("/resend-otp", resendOtp);       // Resend OTP
router.post("/login", loginUser);            // User Login
router.post("/logout", logoutUser);          // User Logout

module.exports = router;