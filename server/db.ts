import mongoose from 'mongoose';

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Connect to MongoDB
export const connectDB = async () => {
  try {
    await mongoose.connect(process.env.DATABASE_URL!, {
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
      socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
    });
    console.log('Connected to MongoDB successfully');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    console.log('Please check:');
    console.log('1. Your MongoDB Atlas cluster is running');
    console.log('2. Your IP address is whitelisted in Atlas (or use 0.0.0.0/0 for development)');
    console.log('3. Your database credentials are correct');
    console.log('4. Your network allows outbound connections on port 27017');
    process.exit(1);
  }
};

export default mongoose;