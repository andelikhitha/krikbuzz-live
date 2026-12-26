require("dotenv").config();

const mongoose = require("mongoose");
const User = require("./models/User");

async function setAdmin() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const user = await User.findOneAndUpdate(
      { email: "andelikhitha2006@gmail.com" },
      { $set: { role: "admin" } },
      { new: true }
    );

    if (!user) {
      console.log("Account not found. Please sign up first.");
      return;
    }

    console.log("Admin role assigned successfully!");
    console.log({
      name: user.name,
      email: user.email,
      role: user.role
    });

  } catch (error) {
    console.error("Error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

setAdmin();