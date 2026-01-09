const { PrismaClient } = require('@prisma/client');

async function main() {
    const prisma = new PrismaClient();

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

    console.log('Updated users:', result.count);
    await prisma.$disconnect();
}

main();
