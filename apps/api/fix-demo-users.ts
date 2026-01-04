import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function fixDemoUsers() {
    const result = await prisma.user.updateMany({
        where: {
            email: {
                endsWith: '@demo.com'
            }
        },
        data: {
            emailVerified: true
        }
    });

    console.log(`Updated ${result.count} demo users - emailVerified set to true`);
}

fixDemoUsers()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
