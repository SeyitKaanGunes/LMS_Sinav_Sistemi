import { Provider } from 'ltijs';
import { prisma } from '../lib/prisma';

let ltiProvider: Provider | null = null;

/**
 * Initialize LTI Provider
 */
export async function initializeLti(): Promise<Provider> {
    if (ltiProvider) {
        return ltiProvider;
    }

    // Get active LTI platform config
    const platform = await prisma.ltiPlatform.findFirst({
        where: { enabled: true },
    });

    if (!platform) {
        throw new Error('No active LTI platform configured');
    }

    // Initialize provider
    ltiProvider = await Provider.setup(
        process.env.LTI_KEY || 'LTIKEY',
        {
            url: process.env.DATABASE_URL || 'postgresql://...',
            connection: { ssl: process.env.NODE_ENV === 'production' },
        },
        {
            appRoute: '/',
            loginRoute: '/api/lti/login',
            sessionTimeoutRoute: '/api/lti/sessionTimeout',
            invalidTokenRoute: '/api/lti/invalidToken',
            keysetRoute: '/api/lti/keys',
            staticPath: '/public',
            cookies: {
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'None',
            },
            devMode: process.env.NODE_ENV !== 'production',
        }
    );

    // Deploy provider
    await ltiProvider.deploy({ serverless: true });

    // Register platform
    await ltiProvider.registerPlatform({
        url: platform.url,
        name: platform.name,
        clientId: platform.clientId,
        authenticationEndpoint: platform.authEndpoint,
        accesstokenEndpoint: platform.tokenEndpoint,
        authConfig: {
            method: 'JWK_SET',
            key: platform.jwksUrl,
        },
    });

    // On connect (successful launch)
    ltiProvider.onConnect(async (token, req, res) => {
        try {
            // Extract LTI data
            const userId = token.user;
            const courseId = token.platformContext?.contextId;
            const resourceId = token.platformContext?.resource?.id;

            // Store launch record
            await prisma.ltiLaunch.create({
                data: {
                    platformId: platform.id,
                    userId: userId || 'unknown',
                    contextId: courseId || null,
                    resourceLinkId: resourceId || null,
                    roles: JSON.stringify(token.userInfo?.roles || []),
                    launchData: JSON.stringify(token),
                },
            });

            // Return success page or redirect
            return res.send(`
        <html>
          <body>
            <h1>LTI Launch Successful!</h1>
            <p>User: ${token.userInfo?.name || 'Unknown'}</p>
            <p>Course: ${courseId || 'N/A'}</p>
            <p>Resource: ${resourceId || 'N/A'}</p>
          </body>
        </html>
      `);
        } catch (error) {
            console.error('LTI launch error:', error);
            return res.status(500).send('Launch failed');
        }
    });

    // On deep linking (content selection)
    ltiProvider.onDeepLinking(async (token, req, res) => {
        try {
            // Return content items
            const items = [
                {
                    type: 'ltiResourceLink',
                    title: 'Mini LMS Quiz',
                    url: `${process.env.API_URL}/api/lti/resource`,
                },
            ];

            const form = await ltiProvider.DeepLinking.createDeepLinkingForm(token, items, {
                message: 'Content selected',
            });

            return res.send(form);
        } catch (error) {
            console.error('Deep linking error:', error);
            return res.status(500).send('Deep linking failed');
        }
    });

    return ltiProvider;
}

/**
 * Get LTI provider instance
 */
export function getLtiProvider(): Provider {
    if (!ltiProvider) {
        throw new Error('LTI provider not initialized');
    }
    return ltiProvider;
}

/**
 * Submit grade to LMS
 */
export async function submitGrade(
    userId: string,
    resourceId: string,
    score: number,
    maxScore: number
): Promise<void> {
    try {
        const provider = getLtiProvider();

        // Find launch record
        const launch = await prisma.ltiLaunch.findFirst({
            where: {
                userId,
                resourceLinkId: resourceId,
            },
            orderBy: {
                createdAt: 'desc',
            },
        });

        if (!launch) {
            throw new Error('No LTI launch record found');
        }

        // Parse launch data
        const launchData = JSON.parse(launch.launchData as string);

        // Submit grade
        const grade = {
            scoreGiven: score,
            scoreMaximum: maxScore,
            activityProgress: 'Completed',
            gradingProgress: 'FullyGraded',
        };

        await provider.Grade.scorePublish(launchData, grade);

        console.log(`Grade submitted: ${score}/${maxScore} for user ${userId}`);
    } catch (error) {
        console.error('Grade submission error:', error);
        throw error;
    }
}
