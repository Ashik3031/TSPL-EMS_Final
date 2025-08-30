// middleware/auth.ts
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { storage } from "../storage";
import { User } from "@shared/schema";

const JWT_SECRET = process.env.JWT_SECRET!;
if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not set");
}

export interface AuthRequest extends Request {
  user?: User & { teamId?: string };
}

function getTokenFromRequest(req: Request): string | undefined {
  // Prefer cookie, but also accept Authorization: Bearer <token>
  const bearer = req.headers.authorization?.startsWith("Bearer ")
    ? req.headers.authorization.slice(7)
    : undefined;
  return req.cookies?.token || bearer;
}

export const authenticateToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const token = getTokenFromRequest(req);

  if (!token) {
    return res.status(401).json({ message: "Access token is required" });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };
    console.log('Decoded token:', decoded); // Debug log
    
    const user = await storage.getUser(decoded.userId);
    console.log('Retrieved user:', user); // Debug log

    if (!user || !user.isActive) {
      console.log('User not found or inactive:', { user: !!user, isActive: user?.isActive }); // Debug log
      return res.status(401).json({ message: "Invalid or inactive user" });
    }

    // Ensure teamId is properly converted to string if it exists
    req.user = {
      ...user,
      teamId: user.teamId ? String(user.teamId) : undefined
    };
    
    return next();
  } catch (err: any) {
    console.error('Authentication error:', err); // Debug log
    
    // Check error name instead of instanceof
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: "Token expired" });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: "Invalid token" });
    }
    if (err.name === 'NotBeforeError') {
      return res.status(401).json({ message: "Token not active" });
    }
    
    return res.status(500).json({ message: "Authentication failed" });
  }
};

export const requireRole = (roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }
    
    console.log('User role check:', { userRole: req.user.role, requiredRoles: roles }); // Debug log
    
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Insufficient permissions" });
    }
    return next();
  };
};

export const generateToken = (userId: string): string => {
  // Ensure userId is a string and not undefined
  const userIdString = String(userId);
  console.log('generateToken input:', { originalUserId: userId, convertedUserId: userIdString }); // Debug log
  
  if (!userIdString || userIdString === 'undefined' || userIdString === 'null') {
    throw new Error(`Invalid userId provided to generateToken: ${userId}`);
  }
  
  console.log('Generating token for userId:', userIdString); // Debug log
  return jwt.sign({ userId: userIdString }, JWT_SECRET, { expiresIn: "7d" });
};