
require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const User = require("./models/User");

async function resetPassword() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const password = crypto.randomBytes(12).toString("base64url");
    const hash = await bcrypt.hash(password, 12);

    const result = await User.updateOne(
      { email: "likhitha.test@gmail.com" },
      { $set: { password: hash } }
    );

    if (result.matchedCount === 0) {
      console.log("Account not found.");
    } else {
      console.log("Password reset successful!");
      console.log("Temporary password:", password);
    }
  } catch (error) {
    console.error("Reset failed:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

resetPassword();
