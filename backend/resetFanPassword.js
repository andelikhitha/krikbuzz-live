require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("./models/User");

async function resetPassword() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const password = "likhitha";
    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.findOneAndUpdate(
      { email: "likhitha.test@gmail.com" },
      { $set: { password: hashedPassword } },
      { returnDocument: "after" }
    );

    if (!user) {
      console.log("Fan account not found.");
      return;
    }

    console.log("Fan password reset successfully.");
    console.log("Account:", user.email);
    console.log("Role:", user.role);

  } catch (error) {
    console.error(error.message);
  } finally {
    await mongoose.disconnect();
  }
}

resetPassword();