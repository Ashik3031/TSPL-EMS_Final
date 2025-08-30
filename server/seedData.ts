import bcrypt from "bcrypt";
import { storage } from "./storage";

export async function seedDatabase() {
  try {
    console.log("Starting database seeding...");

    // Check if admin user already exists
    const existingAdmin = await storage.getUserByEmail("admin@telestation.com");
    if (existingAdmin) {
      console.log("Database already seeded, skipping...");
      return;
    }

    // Hash passwords
    const adminPassword = await bcrypt.hash("admin123", 10);
    // const tlPassword = await bcrypt.hash("tl123", 10);
    // const agentPassword = await bcrypt.hash("agent123", 10);

    // Create admin user
    const admin = await storage.createUser({
      role: "ADMIN",
      name: "System Admin",
      email: "admin@telestation.com",
      passwordHash: adminPassword,
      avatarUrl: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=face",
      isActive: true,
    });

  } catch (error) {
    console.error("Error seeding database:", error);
  }
}