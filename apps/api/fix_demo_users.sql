-- SQL to fix demo user email verification
-- Run this in your database or use Prisma Studio

UPDATE users 
SET email_verified = true 
WHERE email IN (
  'superadmin@demo.com',
  'admin@demo.com',
  'instructor@demo.com',
  'assistant@demo.com',
  'student@demo.com',
  'student2@demo.com',
  'guest@demo.com'
);
