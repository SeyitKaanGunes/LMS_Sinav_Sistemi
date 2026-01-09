import { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth';
import { authOptions } from './auth/[...nextauth]';
import { savePushSubscription } from '@/lib/webPush';

export default async function handler(
    req: NextApiRequest,
    res: NextApiResponse
) {
    const session = await getServerSession(req, res, authOptions);

    if (!session?.user) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    if (req.method === 'POST') {
        try {
            const subscription = req.body;

            await savePushSubscription(session.user.id, subscription);

            return res.status(200).json({ message: 'Subscription saved' });
        } catch (error) {
            console.error('Save subscription error:', error);
            return res.status(500).json({ error: 'Failed to save subscription' });
        }
    }

    if (req.method === 'DELETE') {
        try {
            // Remove subscription
            await savePushSubscription(session.user.id, null as any);

            return res.status(200).json({ message: 'Subscription removed' });
        } catch (error) {
            return res.status(500).json({ error: 'Failed to remove subscription' });
        }
    }

    res.setHeader('Allow', ['POST', 'DELETE']);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
}
