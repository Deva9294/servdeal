import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Wallet from '../models/Wallet.js';

const PRIMARY_ADMIN = Object.freeze({
  name: 'Ravi Shankar Pradhan',
  email: 'admin@servdeal.in',
  phone: '9294899787',
});

const run = async () => {
  const password = process.env.PRIMARY_SUPERADMIN_PASSWORD;
  if (!password || password.length < 14) {
    throw new Error('Set PRIMARY_SUPERADMIN_PASSWORD to a unique password of at least 14 characters.');
  }

  await connectDB();

  const existingIdentity = await User.findOne({
    $or: [
      { email: PRIMARY_ADMIN.email },
      { phone: PRIMARY_ADMIN.phone },
    ],
  }).select('_id email phone role');

  if (existingIdentity) {
    throw new Error(
      'The configured email or phone already belongs to an account. No account was changed; inspect the existing account securely before proceeding.'
    );
  }

  const existingSuperAdmin = await User.exists({ role: 'superadmin' });
  if (existingSuperAdmin) {
    throw new Error(
      'A superadmin account already exists. Bootstrap stopped to prevent creating or replacing another owner account.'
    );
  }

  const referralCode = `SD${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const user = await User.create({
    ...PRIMARY_ADMIN,
    password,
    role: 'superadmin',
    isVerified: true,
    isBlocked: false,
    referralCode,
  });

  try {
    await Wallet.create({ user: user._id });
  } catch (error) {
    await User.deleteOne({ _id: user._id });
    throw error;
  }

  console.log('Primary Super Admin account created successfully.');
  console.log(`Email: ${PRIMARY_ADMIN.email}`);
  console.log(`Phone: ${PRIMARY_ADMIN.phone}`);
  console.log('Password was read from PRIMARY_SUPERADMIN_PASSWORD and was not printed.');
};

run()
  .catch((error) => {
    console.error(`Primary Super Admin bootstrap failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
